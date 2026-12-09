const { Pool } = require("pg");

require("dotenv").config({ quiet: true });

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is required. Copy .env.example to .env and set it.");
}

const onVercel = Boolean(process.env.VERCEL);

const pool = new Pool({
  connectionString: connectionStringForRuntime(connectionString),
  max: onVercel ? 1 : 10,
  idleTimeoutMillis: onVercel ? 5_000 : 30_000,
  connectionTimeoutMillis: 10_000,
});

function connectionStringForRuntime(url) {
  let next = url.replaceAll("sslmode=require", "sslmode=verify-full");
  if (onVercel && !next.includes("-pooler.")) {
    next = next.replace(/@(ep-[^.]+)\./, "@$1-pooler.");
  }
  return next;
}

module.exports = { pool };
