import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const MAX_GZIP_BYTES = 200 * 1024;
const NEXT_DIR = path.resolve(import.meta.dirname, "..", ".next");
const BUILD_MANIFEST_PATH = path.join(NEXT_DIR, "build-manifest.json");

if (!fs.existsSync(BUILD_MANIFEST_PATH)) {
  console.error("Missing .next/build-manifest.json. Run `pnpm --filter @circle/web build` first.");
  process.exit(1);
}

const manifest = JSON.parse(fs.readFileSync(BUILD_MANIFEST_PATH, "utf8"));
const sharedFiles = new Set([...(manifest.rootMainFiles ?? []), ...(manifest.polyfillFiles ?? [])]);

function gzipSize(relPath) {
  if (!relPath.endsWith(".js")) {
    return 0;
  }
  const abs = path.join(NEXT_DIR, relPath);
  return fs.existsSync(abs) ? zlib.gzipSync(fs.readFileSync(abs)).length : 0;
}

let sharedBytes = 0;
for (const rel of sharedFiles) {
  sharedBytes += gzipSize(rel);
}

console.log(
  `Root shared first-load JS (gzipped): ${(sharedBytes / 1024).toFixed(1)} KB (budget: 200.0 KB)`,
);

let failed = false;
if (sharedBytes > MAX_GZIP_BYTES) {
  console.error(`FAIL: Root shared JS ${(sharedBytes / 1024).toFixed(1)} KB exceeds 200 KB budget`);
  failed = true;
}

const routeGroups = manifest.pagesChunkGroupBootstrapParams ?? {};
for (const [route, meta] of Object.entries(routeGroups)) {
  const uniqueJs = new Set([...sharedFiles, ...(meta?.otherChunks ?? [])]);
  let routeBytes = 0;
  for (const rel of uniqueJs) {
    routeBytes += gzipSize(rel);
  }
  const kb = routeBytes / 1024;
  console.log(`  ${route}: ${kb.toFixed(1)} KB gzipped`);
  if (routeBytes > MAX_GZIP_BYTES) {
    console.error(`FAIL: ${route} (${kb.toFixed(1)} KB) exceeds 200 KB gzipped budget`);
    failed = true;
  }
}

if (failed) {
  process.exit(1);
}
console.log("All routes within 200 KB gzipped first-load JS budget.");
