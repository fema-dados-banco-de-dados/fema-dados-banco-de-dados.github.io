-- Execute no Query Tool, selecionando o banco tp_fema.
-- Os valores abaixo correspondem à amostra de 10.000 registros preparada na Entrega 3.
SELECT 'estado' AS tabela, COUNT(*) AS registros FROM estado
UNION ALL SELECT 'condado', COUNT(*) FROM condado
UNION ALL SELECT 'localizacao', COUNT(*) FROM localizacao
UNION ALL SELECT 'incidente', COUNT(*) FROM incidente
UNION ALL SELECT 'desastre', COUNT(*) FROM desastre
UNION ALL SELECT 'desastre_afetou_lugar', COUNT(*) FROM desastre_afetou_lugar
UNION ALL SELECT 'incidente_ocorre_local', COUNT(*) FROM incidente_ocorre_local;
