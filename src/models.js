const { pool } = require("./db");
const { parseModelsQuery, validationProblem, buildSearch } = require("./modelsQuery");

async function listModels(query) {
  const parsed = parseModelsQuery(query);
  if (!parsed.ok) {
    return { status: 400, body: validationProblem(parsed.errors) };
  }

  const { whereSql, params } = buildSearch(parsed.q);
  const limitIndex = params.length + 1;
  const offsetIndex = params.length + 2;
  const orderSql = `${parsed.sortColumn} ${parsed.sortDir.toUpperCase()}, id ASC`;

  const [countResult, rowsResult] = await Promise.all([
    pool.query(
      `SELECT COUNT(*)::int AS total FROM intelligence.models ${whereSql}`,
      params
    ),
    pool.query(
      `
      SELECT id::int AS id,
             model_name AS "modelName",
             provider,
             to_char(launch_date, 'YYYY-MM-DD') AS "launchDate",
             use_case AS "useCase",
             global_usage AS "globalUsage",
             reliability_score AS "reliabilityScore"
      FROM intelligence.models
      ${whereSql}
      ORDER BY ${orderSql}
      LIMIT $${limitIndex} OFFSET $${offsetIndex}
      `,
      [...params, parsed.limit, parsed.offset]
    ),
  ]);

  return {
    status: 200,
    body: {
      rows: rowsResult.rows,
      total: countResult.rows[0].total,
      offset: parsed.offset,
      limit: parsed.limit,
    },
  };
}

module.exports = { listModels };
