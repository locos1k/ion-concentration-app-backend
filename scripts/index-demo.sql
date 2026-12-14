-- Демонстрация индекса по молярной концентрации (доп. задание «Индексы»).
-- Выполнять в Adminer (http://localhost:8081, БД solutions_db) или psql:
--   docker exec -i solutions_db psql -U solutions_user -d solutions_db < scripts/index-demo.sql

-- 1. Создать индекс (он же создаётся миграцией npm run migrate из @Index в solution.entity.ts)
CREATE INDEX IF NOT EXISTS idx_solutions_molar_concentration ON solutions (molar_concentration);

-- 2. План и время запроса С индексом (узкий диапазон концентрации)
EXPLAIN ANALYZE
SELECT * FROM solutions
WHERE status = 'published' AND molar_concentration BETWEEN 0.1 AND 0.12
ORDER BY solution_id;

-- 3. Удалить индекс
DROP INDEX idx_solutions_molar_concentration;

-- 4. Тот же запрос БЕЗ индекса (Seq Scan, время заметно больше)
EXPLAIN ANALYZE
SELECT * FROM solutions
WHERE status = 'published' AND molar_concentration BETWEEN 0.1 AND 0.12
ORDER BY solution_id;

-- 5. Вернуть индекс после демонстрации
CREATE INDEX idx_solutions_molar_concentration ON solutions (molar_concentration);