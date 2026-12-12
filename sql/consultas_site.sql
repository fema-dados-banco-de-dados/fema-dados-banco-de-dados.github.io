-- Consultas representativas do FEMA Atlas, sobre NOSSO banco tp_fema.
-- Execute no Query Tool para demonstrar o mesmo dado que aparece no website.

-- 1) Quatro indicadores que aparecem na Visão geral
SELECT
 (SELECT COUNT(*) FROM desastre) AS desastres,
 (SELECT COUNT(*) FROM incidente) AS incidentes,
 (SELECT COUNT(*) FROM localizacao) AS localizacoes,
 (SELECT COUNT(*) FROM desastre_afetou_lugar) AS areas_afetadas;

-- 2) Tipos de incidentes mais frequentes
SELECT i.tipo_incidente, COUNT(*) AS total_desastres
FROM desastre d
JOIN incidente i ON i.id_incidente = d.id_incidente
GROUP BY i.tipo_incidente
ORDER BY total_desastres DESC, i.tipo_incidente
LIMIT 7;

-- 3) Ranking de estados mais afetados, usando o codigo_lugar ADAPTADO
--    do nosso banco: o codigo comeca com a UF numérica de dois digitos.
SELECT e.sigla_estado AS estado,
       COUNT(DISTINCT af.numero_desastre) AS desastres,
       COUNT(*) AS registros_areas
FROM desastre_afetou_lugar af
JOIN estado e ON LEFT(af.codigo_lugar, 2) = LPAD(e.id_estado::text, 2, '0')
GROUP BY e.id_estado, e.sigla_estado
ORDER BY desastres DESC, estado
LIMIT 10;

-- 4) Distribuição temporal
SELECT EXTRACT(YEAR FROM i.data_inicio)::int AS ano,
       COUNT(DISTINCT d.numero_desastre) AS desastres,
       COUNT(DISTINCT i.id_incidente) AS incidentes
FROM desastre d
JOIN incidente i ON i.id_incidente = d.id_incidente
WHERE i.data_inicio IS NOT NULL
GROUP BY 1
ORDER BY ano DESC
LIMIT 10;

-- 5) Programas de assistência por tipo de incidente
SELECT i.tipo_incidente AS tipo,
       COUNT(DISTINCT d.numero_desastre) AS desastres,
       COUNT(DISTINCT af.numero_desastre) FILTER (WHERE af.declaracao_ia IS TRUE) AS com_ia,
       COUNT(DISTINCT af.numero_desastre) FILTER (WHERE af.declaracao_pa IS TRUE) AS com_pa
FROM desastre d
JOIN incidente i ON i.id_incidente = d.id_incidente
JOIN desastre_afetou_lugar af ON af.numero_desastre = d.numero_desastre
GROUP BY i.tipo_incidente
ORDER BY desastres DESC, tipo
LIMIT 10;
