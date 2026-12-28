import { pathToFileURL } from "node:url";
import express from "express";
import { loadDotenvIfPresent, parseApiEnv } from "./lib/env.js";

export function createPlaceholderApp() {
  const app = express();
  app.get("/health/live", (_req, res) => {
    res.status(200).json({ status: "ok" });
  });
  return app;
}

const isEntrypoint =
  typeof process.argv[1] === "string" && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntrypoint) {
  loadDotenvIfPresent();
  const env = parseApiEnv(process.env);
  const app = createPlaceholderApp();
  app.listen(env.PORT, () => {
    console.log(`Circle API Phase 0 bootstrap listening on port ${String(env.PORT)}`);
  });
}
