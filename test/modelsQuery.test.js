const assert = require("node:assert/strict");
const test = require("node:test");
const { parseModelsQuery, buildSearch } = require("../src/modelsQuery");

test("defaults match the models list API", () => {
  const parsed = parseModelsQuery({});
  assert.equal(parsed.ok, true);
  assert.equal(parsed.q, "");
  assert.equal(parsed.sortKey, "globalUsage");
  assert.equal(parsed.sortDir, "desc");
  assert.equal(parsed.offset, 0);
  assert.equal(parsed.limit, 20);
});

test("accepts case-insensitive sort direction and trims the search", () => {
  const parsed = parseModelsQuery({
    q: "  qwen   NVIDIA ",
    sortKey: "modelName",
    sortDir: "Asc",
    offset: "5",
    limit: "2",
  });
  assert.equal(parsed.ok, true);
  assert.equal(parsed.q, "qwen   NVIDIA");
  assert.equal(parsed.sortDir, "asc");
  assert.equal(parsed.offset, 5);
  assert.equal(parsed.limit, 2);
});

test("rejects invalid sort, direction, offset, and limit together", () => {
  const parsed = parseModelsQuery({
    sortKey: "bogus",
    sortDir: "sideways",
    offset: "-1",
    limit: "0",
  });
  assert.equal(parsed.ok, false);
  assert.deepEqual(Object.keys(parsed.errors), ["sortKey", "sortDir", "offset", "limit"]);
  assert.match(parsed.errors.sortKey[0], /modelName, provider, launchDate/);
  assert.equal(parsed.errors.sortDir[0], "sortDir must be asc or desc.");
  assert.equal(parsed.errors.offset[0], "offset must be 0 or greater.");
  assert.equal(parsed.errors.limit[0], "limit must be between 1 and 100.");
});

test("rejects non-integers and a limit above 100", () => {
  const parsed = parseModelsQuery({ offset: "abc", limit: "101" });
  assert.equal(parsed.errors.offset[0], "offset must be an integer.");
  assert.equal(parsed.errors.limit[0], "limit must be between 1 and 100.");
});

test("search keeps an exact catalog name whole and ORs other words", () => {
  assert.deepEqual(buildSearch("  "), { whereSql: "", params: [] });

  const { whereSql, params } = buildSearch("qwen  100%_cpu");
  assert.match(whereSql, /lower\(exact.model_name\) = lower\(\$1\)/);
  assert.match(whereSql, /word_similarity\(\$2, model_name\) >= 0.4/);
  assert.match(whereSql, /word_similarity\(\$4, provider\) >= 0.4/);
  assert.deepEqual(params, ["qwen  100%_cpu", "qwen", "%qwen%", "100%_cpu", "%100\\%\\_cpu%"]);
});
