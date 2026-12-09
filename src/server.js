const express = require("express");
const cors = require("cors");
const { listModels } = require("./models");

function createApp() {
  const app = express();
  app.disable("x-powered-by");

  const origin = process.env.CORS_ORIGIN || "*";
  app.use(cors({ origin }));

  app.get("/api/models", async (req, res) => {
    const result = await listModels(req.query);
    if (result.status === 400) {
      res.status(400).type("application/problem+json").json(result.body);
      return;
    }
    res.json(result.body);
  });

  app.use((error, _req, res, _next) => {
    console.error(error);
    res.status(500).json({
      title: "Internal server error",
      status: 500,
    });
  });

  return app;
}

function start() {
  const app = createApp();
  const port = Number(process.env.PORT) || 3000;
  const server = app.listen(port, () => {
    console.log(`Models API listening on http://localhost:${port}`);
  });
  return server;
}

if (require.main === module) {
  start();
}

module.exports = { createApp, start };
