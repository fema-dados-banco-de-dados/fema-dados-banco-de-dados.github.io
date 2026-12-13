'use strict';
// Catálogo fixo das seções 8, 9, 10 e 11 do PDF final. Nunca aceita SQL do navegador.
const entry = (id, category, title, description, page, sql) => ({id, category, title, description, page, sql});
const queries = [
entry('q01','Seleção e projeção','Declarações de grande desastre (DR)','Recupera títulos das declarações DR.',11,`SELECT titulo AS "Titulo do desastre"
FROM desastre
WHERE tipo_declaracao = 'DR'
LIMIT 10`),
entry('q02','Seleção e projeção','Incidentes de 1955 a 1970','Recupera tipos de incidentes iniciados nesse intervalo.',12,`SELECT tipo_incidente
FROM incidente
WHERE data_inicio BETWEEN '1955-01-01' AND '1970-12-31'
LIMIT 10`),
entry('q03','Junção de duas relações','Incidente e título do desastre','Relaciona cada declaração ao incidente que a originou.',13,`SELECT tipo_incidente, titulo
FROM incidente
INNER JOIN desastre ON desastre.id_incidente = incidente.id_incidente
LIMIT 10`),
entry('q04','Junção de duas relações','Localização e condado','Relaciona o tipo de área ao nome do condado.',14,`SELECT tipo_area, nome_condado
FROM localizacao
INNER JOIN condado ON condado.id_condado = localizacao.id_condado
LIMIT 10`),
entry('q05','Junção de duas relações','Condado e estado','Retorna o nome do condado e a sigla do estado correspondente.',15,`SELECT nome_condado, sigla_estado
FROM condado
INNER JOIN estado ON condado.id_estado = estado.id_estado
LIMIT 10`),
entry('q06','Junção de três ou mais relações','Localização, condado e estado','Retorna o código do lugar, condado, sigla estadual e região.',16,`SELECT codigo_lugar, nome_condado, sigla_estado, regiao
FROM condado
INNER JOIN estado ON condado.id_estado = estado.id_estado
INNER JOIN localizacao ON localizacao.id_condado = condado.id_condado
LIMIT 10`),
entry('q07','Junção de três ou mais relações','Desastre, incidente e área de ocorrência','Relaciona o desastre ao incidente, suas datas e as áreas onde o incidente ocorreu.',17,`SELECT tipo_incidente, titulo, data_inicio, data_fim, area
FROM desastre
INNER JOIN incidente ON desastre.id_incidente = incidente.id_incidente
INNER JOIN incidente_ocorre_local ON incidente_ocorre_local.id_incidente = incidente.id_incidente
INNER JOIN localizacao ON localizacao.codigo_lugar = incidente_ocorre_local.codigo_lugar
LIMIT 10`),
entry('q08','Junção de três ou mais relações','Desastre, área e programas de assistência','Exibe os quatro indicadores de programas declarados por área afetada.',18,`SELECT titulo, area, declaracao_hm, declaracao_pa, declaracao_ia, declaracao_ih
FROM desastre
INNER JOIN desastre_afetou_lugar ON desastre_afetou_lugar.numero_desastre = desastre.numero_desastre
INNER JOIN localizacao ON localizacao.codigo_lugar = desastre_afetou_lugar.codigo_lugar
LIMIT 10`),
entry('q09','Agregação sobre junções','Desastres por localização','Conta declarações distintas de desastre por código de lugar.',19,`SELECT desastre_afetou_lugar.codigo_lugar,
       COUNT(DISTINCT desastre.numero_desastre) AS quantidade_desastres
FROM desastre
INNER JOIN desastre_afetou_lugar ON desastre.numero_desastre = desastre_afetou_lugar.numero_desastre
GROUP BY desastre_afetou_lugar.codigo_lugar
LIMIT 10`),
entry('q10','Agregação sobre junções','Desastres por tipo de incidente','Conta as declarações de desastre associadas a cada tipo de incidente.',20,`SELECT incidente.tipo_incidente,
       COUNT(desastre.numero_desastre) AS quantidade_desastres
FROM desastre
INNER JOIN incidente ON desastre.id_incidente = incidente.id_incidente
GROUP BY incidente.tipo_incidente
LIMIT 10`),
entry('q11','Datas e textos (seção 10)','Incidentes por ano','Agrupa incidentes pelo ano de início usando EXTRACT.',26,`SELECT EXTRACT(YEAR FROM data_inicio) AS ano,
       COUNT(*) AS quantidade_incidentes
FROM incidente
WHERE data_inicio IS NOT NULL
GROUP BY EXTRACT(YEAR FROM data_inicio)
ORDER BY ano`),
entry('q12','Datas e textos (seção 10)','Duração dos incidentes','Calcula a diferença entre as datas de fim e início em dias.',26,`SELECT tipo_incidente, data_inicio, data_fim,
       data_fim - data_inicio AS duracao_dias
FROM incidente
WHERE data_inicio IS NOT NULL AND data_fim IS NOT NULL
ORDER BY duracao_dias DESC`),
entry('q13','Datas e textos (seção 10)','Filtro textual de desastres','Busca os termos hurricane e storm sem distinguir maiúsculas de minúsculas. Mantém o filtro original do PDF.',27,`SELECT titulo, tipo_incidente_designado, codigo_declaracao_fema
FROM desastre
WHERE tipo_incidente_designado ILIKE '%hurricane%'
   OR titulo ILIKE '%storm%'
ORDER BY numero_desastre DESC`)
].map(q=>({...q, sql: q.sql + (/\bLIMIT\s+10$/i.test(q.sql) ? '' : '\nLIMIT 10') + ';', limitedForSite:Number(q.id.slice(1))>10}));
const comparisons = [
{ id:'c01',title:'Declarações DR',page:'21–22',times:[0.034,0.022],conclusion:'A diferença observada foi pequena; a forma 1 é mais direta.',forms:[`SELECT titulo FROM desastre
WHERE tipo_declaracao = 'DR'
LIMIT 10;`,`SELECT titulo FROM desastre
WHERE numero_desastre IN (
  SELECT numero_desastre FROM desastre WHERE tipo_declaracao = 'DR'
)
LIMIT 10;`]},
{ id:'c02',title:'Incidentes entre 1955 e 1970',page:'22',times:[0.974,0.025],conclusion:'A forma 2 teve menor tempo no teste registrado.',forms:[queries[1].sql,`SELECT tipo_incidente FROM incidente
WHERE data_inicio >= '1955-01-01' AND data_inicio < '1971-01-01'
LIMIT 10;`]},
{ id:'c03',title:'Tipo de incidente e título do desastre',page:'23',times:[6.949,0.122],conclusion:'A forma 2 teve menor tempo no teste; a forma 1 é mais fácil de entender.',forms:[`SELECT incidente.tipo_incidente, desastre.titulo
FROM incidente INNER JOIN desastre ON desastre.id_incidente = incidente.id_incidente
LIMIT 10;`,`SELECT incidente.tipo_incidente, desastre.titulo
FROM incidente CROSS JOIN LATERAL (
  SELECT titulo FROM desastre WHERE desastre.id_incidente = incidente.id_incidente
) AS desastre
LIMIT 10;`]},
{ id:'c04',title:'Nome do condado e sigla do estado',page:'24',times:[2.890,0.244],conclusion:'A forma 2 teve menor tempo no teste registrado.',forms:[`SELECT condado.nome_condado, estado.sigla_estado
FROM condado INNER JOIN estado ON condado.id_estado = estado.id_estado
LIMIT 10;`,`SELECT nome_condado, (
  SELECT sigla_estado FROM estado WHERE estado.id_estado = condado.id_estado
) AS sigla_estado
FROM condado
LIMIT 10;`]},
{ id:'c05',title:'Localização, condado e estado',page:'25',times:[0.244,0.366],conclusion:'A forma 1 teve menor tempo no teste registrado.',forms:[queries[5].sql,`SELECT localizacao.codigo_lugar, condado.nome_condado,
  (SELECT estado.sigla_estado FROM estado WHERE estado.id_estado = condado.id_estado) AS sigla_estado,
  (SELECT estado.regiao FROM estado WHERE estado.id_estado = condado.id_estado) AS regiao
FROM localizacao INNER JOIN condado ON condado.id_condado = localizacao.id_condado
LIMIT 10;`]}
];
const pdfReports = {
  declarations: `SELECT tipo_declaracao, COUNT(*) AS total_desastres
FROM desastre
GROUP BY tipo_declaracao
ORDER BY total_desastres DESC
LIMIT 10`,
  states_pdf: `SELECT estado.sigla_estado,
       COUNT(DISTINCT desastre_afetou_lugar.numero_desastre) AS total_desastres
FROM estado
INNER JOIN condado ON condado.id_estado = estado.id_estado
INNER JOIN localizacao ON localizacao.id_condado = condado.id_condado
INNER JOIN desastre_afetou_lugar ON desastre_afetou_lugar.codigo_lugar = localizacao.codigo_lugar
GROUP BY estado.sigla_estado
ORDER BY total_desastres DESC
LIMIT 10`,
  months: `SELECT EXTRACT(MONTH FROM data_inicio) AS mes,
       COUNT(*) AS total_incidentes
FROM incidente
WHERE data_inicio IS NOT NULL
GROUP BY EXTRACT(MONTH FROM data_inicio)
ORDER BY EXTRACT(MONTH FROM data_inicio) ASC
LIMIT 10`,
  months_all: `SELECT EXTRACT(MONTH FROM data_inicio) AS mes,
       COUNT(*) AS total_incidentes
FROM incidente
WHERE data_inicio IS NOT NULL
GROUP BY EXTRACT(MONTH FROM data_inicio)
ORDER BY EXTRACT(MONTH FROM data_inicio) ASC`
};
module.exports = { queries, comparisons, pdfReports };
