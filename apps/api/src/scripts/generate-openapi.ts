import fs from "node:fs";
import path from "node:path";
import { buildOpenApiDocument } from "../lib/openapi.js";

const outputPath = path.resolve(import.meta.dirname, "../../openapi.json");
const rendered = `${JSON.stringify(buildOpenApiDocument(), null, 2)}\n`;
const isCheck = process.argv.includes("--check");

if (isCheck) {
  if (!fs.existsSync(outputPath)) {
    console.error(
      "apps/api/openapi.json is missing. Run pnpm --filter @circle/api openapi:generate.",
    );
    process.exit(1);
  }
  const existing = fs.readFileSync(outputPath, "utf8").replaceAll("\r\n", "\n");
  if (existing !== rendered) {
    console.error(
      "apps/api/openapi.json is out of date. Run pnpm --filter @circle/api openapi:generate.",
    );
    process.exit(1);
  }
  console.log("OpenAPI document is up to date.");
} else {
  fs.writeFileSync(outputPath, rendered, "utf8");
  console.log(`Generated ${outputPath}`);
}
