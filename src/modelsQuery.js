const WORD_SIMILARITY_THRESHOLD = 0.4;

const SORT_COLUMNS = {
  modelName: "model_name",
  provider: "provider",
  launchDate: "launch_date",
  useCase: "use_case",
  globalUsage: "global_usage",
  reliabilityScore: "reliability_score",
};

const SORT_KEYS = Object.keys(SORT_COLUMNS);
const DEFAULT_SORT_KEY = "globalUsage";
const DEFAULT_SORT_DIR = "desc";
const DEFAULT_OFFSET = 0;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

function parseModelsQuery(query) {
  const errors = {};

  const sortKeyRaw = readString(query.sortKey);
  let sortKey = DEFAULT_SORT_KEY;
  if (sortKeyRaw !== undefined && sortKeyRaw !== "") {
    if (!Object.hasOwn(SORT_COLUMNS, sortKeyRaw)) {
      errors.sortKey = [
        `sortKey must be one of: ${SORT_KEYS.join(", ")}.`,
      ];
    } else {
      sortKey = sortKeyRaw;
    }
  }

  const sortDirRaw = readString(query.sortDir);
  let sortDir = DEFAULT_SORT_DIR;
  if (sortDirRaw !== undefined && sortDirRaw !== "") {
    const normalized = sortDirRaw.toLowerCase();
    if (normalized !== "asc" && normalized !== "desc") {
      errors.sortDir = ["sortDir must be asc or desc."];
    } else {
      sortDir = normalized;
    }
  }

  const offset = readInteger(query.offset, {
    fallback: DEFAULT_OFFSET,
    invalidMessage: "offset must be an integer.",
    tooSmallMessage: "offset must be 0 or greater.",
    min: 0,
  });
  if (offset.error) errors.offset = [offset.error];

  const limit = readInteger(query.limit, {
    fallback: DEFAULT_LIMIT,
    invalidMessage: "limit must be an integer.",
    tooSmallMessage: "limit must be between 1 and 100.",
    tooLargeMessage: "limit must be between 1 and 100.",
    min: 1,
    max: MAX_LIMIT,
  });
  if (limit.error) errors.limit = [limit.error];

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  const q = (readString(query.q) ?? "").trim();

  return {
    ok: true,
    q,
    sortKey,
    sortColumn: SORT_COLUMNS[sortKey],
    sortDir,
    offset: offset.value,
    limit: limit.value,
  };
}

function validationProblem(errors) {
  return {
    type: "https://tools.ietf.org/html/rfc9110#section-15.5.1",
    title: "One or more validation errors occurred.",
    status: 400,
    errors,
  };
}

function buildSearch(q) {
  const query = q.trim();
  if (!query) {
    return { whereSql: "", params: [] };
  }

  // Exact catalog names win. "Mistral" is a provider, so it must not also
  // pull in the model "Mistral Large". Anything else is a word search:
  // case-insensitive substring, or a close trigram match on either field.
  const params = [query];
  const tokenClauses = query.split(/\s+/).filter(Boolean).map((term) => {
    params.push(term);
    const termIndex = params.length;
    params.push(`%${escapeLike(term)}%`);
    const likeIndex = params.length;
    return `(
      model_name ILIKE $${likeIndex} ESCAPE '\\'
      OR provider ILIKE $${likeIndex} ESCAPE '\\'
      OR word_similarity($${termIndex}, model_name) >= ${WORD_SIMILARITY_THRESHOLD}
      OR word_similarity($${termIndex}, provider) >= ${WORD_SIMILARITY_THRESHOLD}
    )`;
  });

  return {
    whereSql: `
      WHERE (
        EXISTS (
          SELECT 1
          FROM intelligence.models exact
          WHERE lower(exact.model_name) = lower($1)
             OR lower(exact.provider) = lower($1)
        )
        AND (lower(model_name) = lower($1) OR lower(provider) = lower($1))
      )
      OR (
        NOT EXISTS (
          SELECT 1
          FROM intelligence.models exact
          WHERE lower(exact.model_name) = lower($1)
             OR lower(exact.provider) = lower($1)
        )
        AND (${tokenClauses.join(" OR ")})
      )
    `,
    params,
  };
}

function escapeLike(value) {
  return value.replaceAll("\\", "\\\\").replaceAll("%", "\\%").replaceAll("_", "\\_");
}

function readString(value) {
  if (value === undefined) return undefined;
  if (Array.isArray(value)) return readString(value[0]);
  if (typeof value !== "string") return "";
  return value.trim();
}

function readInteger(value, rules) {
  if (value === undefined || value === "") {
    return { value: rules.fallback };
  }

  const raw = Array.isArray(value) ? value[0] : value;
  if (typeof raw !== "string" || !/^-?\d+$/.test(raw.trim())) {
    return { error: rules.invalidMessage };
  }

  const number = Number(raw);
  if (!Number.isSafeInteger(number)) {
    return { error: rules.invalidMessage };
  }
  if (number < rules.min) {
    return { error: rules.tooSmallMessage };
  }
  if (rules.max !== undefined && number > rules.max) {
    return { error: rules.tooLargeMessage };
  }
  return { value: number };
}

module.exports = {
  SORT_COLUMNS,
  parseModelsQuery,
  validationProblem,
  buildSearch,
};
