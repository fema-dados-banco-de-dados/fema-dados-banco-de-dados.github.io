'use strict';

require('dotenv').config();
const express = require('express');
const path = require('node:path');
const { Pool } = require('pg');
const { queries, comparisons, pdfReports } = require('./consultas_trabalho.js');
const { findMatchingOriginalTitles } = require('./public/translations.js');

const app = express();
const PORT = Number(process.env.PORT || 3000);

const dbConfig = process.env.DATABASE_URL
  ? { connectionString: process.env.DATABASE_URL }
  : {
      host: process.env.PGHOST || 'localhost',
      port: Number(process.env.PGPORT || 5432),
      database: process.env.PGDATABASE || 'tp_fema',
      user: process.env.PGUSER || 'postgres',
      password: process.env.PGPASSWORD || '',
    };

if (process.env.PGSSLMODE === 'require') dbConfig.ssl = { rejectUnauthorized: true };
const pool = new Pool({ ...dbConfig, max: 8, connectionTimeoutMillis: 5000, idleTimeoutMillis: 10000 });
pool.on('error', (err) => console.error('[PostgreSQL] Conexão ociosa falhou:', err.message));

app.disable('x-powered-by');
app.use(express.json({ limit: '12kb' }));
app.use(express.static(path.join(__dirname, 'public')));

function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}
function stringParam(value, max = 120) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}
function intParam(value, fallback, min, max) {
  const n = Number(value);
  return Number.isSafeInteger(n) && n >= min && n <= max ? n : fallback;
}
function nullableYear(value) {
  if (value === undefined || value === null || value === '') return null;
  const n = Number(value);
  return Number.isInteger(n) && n >= 1900 && n <= 2100 ? n : null;
}

app.get('/api/health', asyncHandler(async (_req, res) => {
  const result = await pool.query('SELECT current_database() AS database, current_schema() AS schema');
  res.json({ ok: true, database: result.rows[0].database, schema: result.rows[0].schema });
}));

app.get('/api/overview', asyncHandler(async (_req, res) => {
  const [stats, trend, types, declarations, recent] = await Promise.all([
    pool.query(`
      SELECT
        (SELECT COUNT(*)::int FROM estado) AS estados,
        (SELECT COUNT(*)::int FROM condado) AS condados,
        (SELECT COUNT(*)::int FROM localizacao) AS localizacoes,
        (SELECT COUNT(*)::int FROM incidente) AS incidentes,
        (SELECT COUNT(*)::int FROM desastre) AS desastres,
        (SELECT COUNT(*)::int FROM desastre_afetou_lugar) AS areas_afetadas,
        (SELECT COUNT(*)::int FROM incidente_ocorre_local) AS ocorrencias`),
    pool.query(`
      SELECT EXTRACT(YEAR FROM i.data_inicio)::int AS ano, COUNT(*)::int AS total
      FROM desastre d JOIN incidente i ON i.id_incidente = d.id_incidente
      WHERE i.data_inicio IS NOT NULL
      GROUP BY 1 ORDER BY 1`),
    pool.query(`
      SELECT i.tipo_incidente AS tipo, COUNT(*)::int AS total
      FROM desastre d JOIN incidente i ON i.id_incidente = d.id_incidente
      GROUP BY i.tipo_incidente ORDER BY total DESC, tipo LIMIT 7`),
    pool.query(`
      SELECT tipo_declaracao AS tipo, COUNT(*)::int AS total
      FROM desastre GROUP BY tipo_declaracao ORDER BY total DESC`),
    pool.query(`
      SELECT d.numero_desastre, d.titulo, d.tipo_declaracao,
             i.tipo_incidente, i.data_inicio::text
      FROM desastre d JOIN incidente i ON i.id_incidente = d.id_incidente
      ORDER BY i.data_inicio DESC NULLS LAST, d.numero_desastre DESC LIMIT 6`)
  ]);
  res.json({ stats: stats.rows[0], trend: trend.rows, types: types.rows,
             declarations: declarations.rows, recent: recent.rows });
}));

app.get('/api/options', asyncHandler(async (_req, res) => {
  const [types, states, range] = await Promise.all([
    pool.query(`SELECT DISTINCT i.tipo_incidente AS tipo FROM incidente i
                JOIN desastre d ON d.id_incidente = i.id_incidente
                WHERE i.tipo_incidente IS NOT NULL ORDER BY tipo`),
    pool.query('SELECT id_estado, sigla_estado FROM estado ORDER BY sigla_estado'),
    pool.query(`SELECT MIN(EXTRACT(YEAR FROM data_inicio))::int AS ano_min,
                       MAX(EXTRACT(YEAR FROM data_inicio))::int AS ano_max FROM incidente`)
  ]);
  res.json({ types: types.rows, states: states.rows, range: range.rows[0] });
}));

app.get('/api/disasters', asyncHandler(async (req, res) => {
  const search = stringParam(req.query.search, 100);
  const incident = stringParam(req.query.incident, 100);
  const declaration = stringParam(req.query.declaration, 10);
  const state = req.query.state === undefined || req.query.state === ''
    ? null : intParam(req.query.state, null, 1, 99);
  const from = nullableYear(req.query.from);
  const to = nullableYear(req.query.to);
  const page = intParam(req.query.page, 1, 1, 100000);
  const limit = intParam(req.query.limit, 10, 1, 50);

  const clauses = [];
  const params = [];
  const add = (value, sql) => { params.push(value); clauses.push(sql(params.length)); };
  // Pesquisa em todos os registros antes da contagem e da paginação.
  // A lista de títulos originais vem do dicionário de tradução da interface.
  // strpos trata o texto pesquisado literalmente (inclusive % e _).
  if (search) {
    const matchingTitles = findMatchingOriginalTitles(search);
    params.push(search, matchingTitles);
    const searchRef = params.length - 1;
    const titleRef = params.length;
    clauses.push(`(
      strpos(lower(d.titulo), lower($${searchRef}::text)) > 0
      OR strpos(lower(d.codigo_declaracao_fema), lower($${searchRef}::text)) > 0
      OR strpos(d.numero_desastre::text, $${searchRef}::text) > 0
      OR d.titulo = ANY($${titleRef}::text[])
    )`);
  }
  if (incident) add(incident, n => `i.tipo_incidente = $${n}`);
  if (declaration) add(declaration, n => `d.tipo_declaracao = $${n}`);
  if (state !== null) add(String(state).padStart(2, '0'), n => `EXISTS (
    SELECT 1 FROM desastre_afetou_lugar af
    WHERE af.numero_desastre = d.numero_desastre AND LEFT(af.codigo_lugar, 2) = $${n}
  )`);
  if (from !== null) add(from, n => `EXTRACT(YEAR FROM i.data_inicio)::int >= $${n}`);
  if (to !== null) add(to, n => `EXTRACT(YEAR FROM i.data_inicio)::int <= $${n}`);
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const fromJoin = `FROM desastre d JOIN incidente i ON i.id_incidente = d.id_incidente ${where}`;
  const countResult = await pool.query(`SELECT COUNT(*)::int AS total ${fromJoin}`, params);
  const count = countResult.rows[0].total;
  const listParams = [...params, limit, (page - 1) * limit];
  const limitRef = params.length + 1;
  const offsetRef = params.length + 2;
  const rowsResult = await pool.query(`
    SELECT d.numero_desastre, d.titulo, d.tipo_declaracao, d.codigo_declaracao_fema,
           i.tipo_incidente, i.data_inicio::text, i.data_fim::text,
           (SELECT COUNT(*)::int FROM desastre_afetou_lugar af
            WHERE af.numero_desastre = d.numero_desastre) AS localidades
    ${fromJoin}
    ORDER BY i.data_inicio DESC NULLS LAST, d.numero_desastre DESC
    LIMIT $${limitRef} OFFSET $${offsetRef}`, listParams);
  res.json({ rows: rowsResult.rows, total: count, page, limit, pages: Math.max(1, Math.ceil(count / limit)) });
}));

app.get('/api/disasters/:number', asyncHandler(async (req, res) => {
  const number = intParam(req.params.number, null, 1, 99999999);
  if (number === null) return res.status(400).json({ error: 'Número de desastre inválido.' });
  const [disaster, locations] = await Promise.all([
    pool.query(`
      SELECT d.numero_desastre, d.titulo, d.tipo_declaracao, d.codigo_declaracao_fema,
             d.tipo_incidente_designado, i.tipo_incidente, i.data_inicio::text,
             i.data_fim::text, i.id_incidente,
             (SELECT COUNT(*)::int FROM desastre_afetou_lugar af
              WHERE af.numero_desastre = d.numero_desastre) AS localidades
      FROM desastre d JOIN incidente i ON i.id_incidente = d.id_incidente
      WHERE d.numero_desastre = $1`, [number]),
    pool.query(`
      SELECT l.codigo_lugar, l.area, l.tipo_area,
             af.declaracao_hm, af.declaracao_pa, af.declaracao_ia, af.declaracao_ih
      FROM desastre_afetou_lugar af
      JOIN localizacao l ON l.codigo_lugar = af.codigo_lugar
      WHERE af.numero_desastre = $1 ORDER BY l.area LIMIT 40`, [number])
  ]);
  if (!disaster.rows.length) return res.status(404).json({ error: 'Desastre não encontrado.' });
  res.json({ disaster: disaster.rows[0], locations: locations.rows });
}));

const reportQueries = {
  ...pdfReports,
  states: `
    SELECT e.sigla_estado AS estado,
           COUNT(DISTINCT af.numero_desastre)::int AS desastres,
           COUNT(*)::int AS registros_areas
    FROM desastre_afetou_lugar af
    JOIN estado e ON LEFT(af.codigo_lugar, 2) = LPAD(e.id_estado::text, 2, '0')
    GROUP BY e.id_estado, e.sigla_estado
    ORDER BY desastres DESC, estado LIMIT 10`,
  years: `
    SELECT EXTRACT(YEAR FROM i.data_inicio)::int AS ano,
           COUNT(DISTINCT d.numero_desastre)::int AS desastres,
           COUNT(DISTINCT i.id_incidente)::int AS incidentes
    FROM desastre d JOIN incidente i ON i.id_incidente = d.id_incidente
    WHERE i.data_inicio IS NOT NULL
    GROUP BY 1 ORDER BY ano DESC LIMIT 10`,
  assistance: `
    SELECT i.tipo_incidente AS tipo,
           COUNT(DISTINCT d.numero_desastre)::int AS desastres,
           COUNT(DISTINCT af.numero_desastre) FILTER (WHERE af.declaracao_ia IS TRUE)::int AS com_ia,
           COUNT(DISTINCT af.numero_desastre) FILTER (WHERE af.declaracao_pa IS TRUE)::int AS com_pa
    FROM desastre d JOIN incidente i ON i.id_incidente = d.id_incidente
    JOIN desastre_afetou_lugar af ON af.numero_desastre = d.numero_desastre
    GROUP BY i.tipo_incidente ORDER BY desastres DESC, tipo LIMIT 10`
};
app.get('/api/reports/:type', asyncHandler(async (req, res) => {
  if (!Object.hasOwn(reportQueries, req.params.type)) {
    return res.status(404).json({ error: 'Relatório não encontrado.' });
  }
  const result = await pool.query(reportQueries[req.params.type]);
  res.json({ type: req.params.type, rows: result.rows, sql: reportQueries[req.params.type].trim().replace(/;$/, '') + ';' });
}));

// Consultas acadêmicas predefinidas: apenas SELECT, com limite de apresentação.
// O usuário escolhe um identificador, nunca envia SQL para execução.
app.get('/api/trabalho/catalogo', (_req, res) => res.json({ queries, comparisons }));
app.get('/api/trabalho/consulta/:id', asyncHandler(async (req, res) => {
  const query = queries.find(q => q.id === req.params.id);
  if (!query) return res.status(404).json({ error: 'Consulta não encontrada.' });
  const result = await pool.query(query.sql);
  res.json({ id: query.id, columns: result.fields.map(f => f.name), rows: result.rows });
}));
app.get('/api/trabalho/comparacao/:id', asyncHandler(async (req, res) => {
  const comparison = comparisons.find(c => c.id === req.params.id);
  if (!comparison) return res.status(404).json({ error: 'Comparação não encontrada.' });
  const forms = [];
  // Uma conexão, transação somente leitura, medições sequenciais; sem executar SQL arbitrário.
  const client = await pool.connect();
  try {
    await client.query('BEGIN READ ONLY');
    await client.query("SET LOCAL statement_timeout = '5s'");
    for (const sql of comparison.forms) {
      const planResult = await client.query('EXPLAIN (ANALYZE, FORMAT JSON) ' + sql);
      const plan = planResult.rows[0]['QUERY PLAN'][0];
      const result = await client.query(sql);
      forms.push({ execution_ms: plan['Execution Time'], planning_ms: plan['Planning Time'], columns: result.fields.map(f => f.name), rows: result.rows });
    }
    await client.query('COMMIT');
    res.json({ id: comparison.id, forms });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally { client.release(); }
}));

app.use('/api', (_req, res) => res.status(404).json({ error: 'Rota não encontrada.' }));
app.use((err, req, res, _next) => {
  console.error(`[${new Date().toISOString()}] ${req.method} ${req.path}:`, err.message);
  const connectionError = /ECONNREFUSED|ENOTFOUND|password authentication failed|database .* does not exist|Connection terminated|timeout expired/i.test(err.message);
  res.status(503).json({
    error: connectionError
      ? 'Não foi possível acessar o PostgreSQL. Verifique o arquivo .env e se o servidor está iniciado.'
      : 'Falha ao consultar o banco de dados. Confira se as sete tabelas já foram criadas e importadas.'
  });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`\n  DADOS FEMA → http://localhost:${PORT}`);
    console.log(`  Banco: ${process.env.PGDATABASE || 'tp_fema'} | PostgreSQL: ${process.env.PGHOST || 'localhost'}:${process.env.PGPORT || '5432'}\n`);
  });
}
module.exports = { app, pool, reportQueries, intParam, nullableYear };
