-- DADOS FEMA — consultas da Entrega Final
-- Referência: PDF final, seções 8 a 11. Somente leitura.
-- Execute no Query Tool conectado ao tp_fema.
-- As consultas da seção 10 e os relatórios recebem LIMIT 10 para a apresentação.

-- SEÇÃO 8 E 10

-- q01 | Seleção e projeção | Declarações de grande desastre (DR) (p. 11)
SELECT titulo AS "Titulo do desastre"
FROM desastre
WHERE tipo_declaracao = 'DR'
LIMIT 10;

-- q02 | Seleção e projeção | Incidentes de 1955 a 1970 (p. 12)
SELECT tipo_incidente
FROM incidente
WHERE data_inicio BETWEEN '1955-01-01' AND '1970-12-31'
LIMIT 10;

-- q03 | Junção de duas relações | Incidente e título do desastre (p. 13)
SELECT tipo_incidente, titulo
FROM incidente
INNER JOIN desastre ON desastre.id_incidente = incidente.id_incidente
LIMIT 10;

-- q04 | Junção de duas relações | Localização e condado (p. 14)
SELECT tipo_area, nome_condado
FROM localizacao
INNER JOIN condado ON condado.id_condado = localizacao.id_condado
LIMIT 10;

-- q05 | Junção de duas relações | Condado e estado (p. 15)
SELECT nome_condado, sigla_estado
FROM condado
INNER JOIN estado ON condado.id_estado = estado.id_estado
LIMIT 10;

-- q06 | Junção de três ou mais relações | Localização, condado e estado (p. 16)
SELECT codigo_lugar, nome_condado, sigla_estado, regiao
FROM condado
INNER JOIN estado ON condado.id_estado = estado.id_estado
INNER JOIN localizacao ON localizacao.id_condado = condado.id_condado
LIMIT 10;

-- q07 | Junção de três ou mais relações | Desastre, incidente e área de ocorrência (p. 17)
SELECT tipo_incidente, titulo, data_inicio, data_fim, area
FROM desastre
INNER JOIN incidente ON desastre.id_incidente = incidente.id_incidente
INNER JOIN incidente_ocorre_local ON incidente_ocorre_local.id_incidente = incidente.id_incidente
INNER JOIN localizacao ON localizacao.codigo_lugar = incidente_ocorre_local.codigo_lugar
LIMIT 10;

-- q08 | Junção de três ou mais relações | Desastre, área e programas de assistência (p. 18)
SELECT titulo, area, declaracao_hm, declaracao_pa, declaracao_ia, declaracao_ih
FROM desastre
INNER JOIN desastre_afetou_lugar ON desastre_afetou_lugar.numero_desastre = desastre.numero_desastre
INNER JOIN localizacao ON localizacao.codigo_lugar = desastre_afetou_lugar.codigo_lugar
LIMIT 10;

-- q09 | Agregação sobre junções | Desastres por localização (p. 19)
SELECT desastre_afetou_lugar.codigo_lugar,
       COUNT(DISTINCT desastre.numero_desastre) AS quantidade_desastres
FROM desastre
INNER JOIN desastre_afetou_lugar ON desastre.numero_desastre = desastre_afetou_lugar.numero_desastre
GROUP BY desastre_afetou_lugar.codigo_lugar
LIMIT 10;

-- q10 | Agregação sobre junções | Desastres por tipo de incidente (p. 20)
SELECT incidente.tipo_incidente,
       COUNT(desastre.numero_desastre) AS quantidade_desastres
FROM desastre
INNER JOIN incidente ON desastre.id_incidente = incidente.id_incidente
GROUP BY incidente.tipo_incidente
LIMIT 10;

-- q11 | Datas e textos (seção 10) | Incidentes por ano (p. 26)
SELECT EXTRACT(YEAR FROM data_inicio) AS ano,
       COUNT(*) AS quantidade_incidentes
FROM incidente
WHERE data_inicio IS NOT NULL
GROUP BY EXTRACT(YEAR FROM data_inicio)
ORDER BY ano
LIMIT 10;

-- q12 | Datas e textos (seção 10) | Duração dos incidentes (p. 26)
SELECT tipo_incidente, data_inicio, data_fim,
       data_fim - data_inicio AS duracao_dias
FROM incidente
WHERE data_inicio IS NOT NULL AND data_fim IS NOT NULL
ORDER BY duracao_dias DESC
LIMIT 10;

-- q13 | Datas e textos (seção 10) | Filtro textual de desastres (p. 27)
SELECT titulo, tipo_incidente_designado, codigo_declaracao_fema
FROM desastre
WHERE tipo_incidente_designado ILIKE '%hurricane%'
   OR titulo ILIKE '%storm%'
ORDER BY numero_desastre DESC
LIMIT 10;

-- SEÇÃO 9: duas formas de cada consulta; EXPLAIN ANALYZE para medir.

-- c01 | Declarações DR | forma 1 | tempo registrado no PDF: 0.034 ms
SELECT titulo FROM desastre
WHERE tipo_declaracao = 'DR'
LIMIT 10;

-- c01 | Declarações DR | forma 2 | tempo registrado no PDF: 0.022 ms
SELECT titulo FROM desastre
WHERE numero_desastre IN (
  SELECT numero_desastre FROM desastre WHERE tipo_declaracao = 'DR'
)
LIMIT 10;

-- c02 | Incidentes entre 1955 e 1970 | forma 1 | tempo registrado no PDF: 0.974 ms
SELECT tipo_incidente
FROM incidente
WHERE data_inicio BETWEEN '1955-01-01' AND '1970-12-31'
LIMIT 10;

-- c02 | Incidentes entre 1955 e 1970 | forma 2 | tempo registrado no PDF: 0.025 ms
SELECT tipo_incidente FROM incidente
WHERE data_inicio >= '1955-01-01' AND data_inicio < '1971-01-01'
LIMIT 10;

-- c03 | Tipo de incidente e título do desastre | forma 1 | tempo registrado no PDF: 6.949 ms
SELECT incidente.tipo_incidente, desastre.titulo
FROM incidente INNER JOIN desastre ON desastre.id_incidente = incidente.id_incidente
LIMIT 10;

-- c03 | Tipo de incidente e título do desastre | forma 2 | tempo registrado no PDF: 0.122 ms
SELECT incidente.tipo_incidente, desastre.titulo
FROM incidente CROSS JOIN LATERAL (
  SELECT titulo FROM desastre WHERE desastre.id_incidente = incidente.id_incidente
) AS desastre
LIMIT 10;

-- c04 | Nome do condado e sigla do estado | forma 1 | tempo registrado no PDF: 2.89 ms
SELECT condado.nome_condado, estado.sigla_estado
FROM condado INNER JOIN estado ON condado.id_estado = estado.id_estado
LIMIT 10;

-- c04 | Nome do condado e sigla do estado | forma 2 | tempo registrado no PDF: 0.244 ms
SELECT nome_condado, (
  SELECT sigla_estado FROM estado WHERE estado.id_estado = condado.id_estado
) AS sigla_estado
FROM condado
LIMIT 10;

-- c05 | Localização, condado e estado | forma 1 | tempo registrado no PDF: 0.244 ms
SELECT codigo_lugar, nome_condado, sigla_estado, regiao
FROM condado
INNER JOIN estado ON condado.id_estado = estado.id_estado
INNER JOIN localizacao ON localizacao.id_condado = condado.id_condado
LIMIT 10;

-- c05 | Localização, condado e estado | forma 2 | tempo registrado no PDF: 0.366 ms
SELECT localizacao.codigo_lugar, condado.nome_condado,
  (SELECT estado.sigla_estado FROM estado WHERE estado.id_estado = condado.id_estado) AS sigla_estado,
  (SELECT estado.regiao FROM estado WHERE estado.id_estado = condado.id_estado) AS regiao
FROM localizacao INNER JOIN condado ON condado.id_condado = localizacao.id_condado
LIMIT 10;

-- SEÇÃO 11: relatórios

-- declarations
SELECT tipo_declaracao, COUNT(*) AS total_desastres
FROM desastre
GROUP BY tipo_declaracao
ORDER BY total_desastres DESC
LIMIT 10;

-- states_pdf
SELECT estado.sigla_estado,
       COUNT(DISTINCT desastre_afetou_lugar.numero_desastre) AS total_desastres
FROM estado
INNER JOIN condado ON condado.id_estado = estado.id_estado
INNER JOIN localizacao ON localizacao.id_condado = condado.id_condado
INNER JOIN desastre_afetou_lugar ON desastre_afetou_lugar.codigo_lugar = localizacao.codigo_lugar
GROUP BY estado.sigla_estado
ORDER BY total_desastres DESC
LIMIT 10;

-- months
SELECT EXTRACT(MONTH FROM data_inicio) AS mes,
       COUNT(*) AS total_incidentes
FROM incidente
WHERE data_inicio IS NOT NULL
GROUP BY EXTRACT(MONTH FROM data_inicio)
ORDER BY EXTRACT(MONTH FROM data_inicio) ASC
LIMIT 10;

-- months_all
SELECT EXTRACT(MONTH FROM data_inicio) AS mes,
       COUNT(*) AS total_incidentes
FROM incidente
WHERE data_inicio IS NOT NULL
GROUP BY EXTRACT(MONTH FROM data_inicio)
ORDER BY EXTRACT(MONTH FROM data_inicio) ASC;
