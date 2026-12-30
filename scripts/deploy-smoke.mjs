import { pathToFileURL } from "node:url";

const DEFAULT_TIMEOUT_MS = 10 * 60 * 1000;
const DEFAULT_INTERVAL_MS = 10_000;

function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export async function waitForReadySha({
  apiUrl,
  expectedSha,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  intervalMs = DEFAULT_INTERVAL_MS,
  fetchImpl = fetch,
}) {
  const base = apiUrl.replace(/\/+$/, "");
  const deadline = Date.now() + timeoutMs;
  let lastError = "Service did not respond";

  while (Date.now() <= deadline) {
    try {
      const res = await fetchImpl(`${base}/health/ready`);
      if (res.ok) {
        const body = await res.json();
        if (body && body.status === "ready") {
          if (!expectedSha || body.gitSha === expectedSha) {
            return body;
          }
          lastError = `Deployed SHA "${String(body.gitSha)}" does not match expected "${expectedSha}"`;
        } else {
          lastError = `Unexpected /health/ready payload: ${JSON.stringify(body)}`;
        }
      } else {
        lastError = `/health/ready returned HTTP ${String(res.status)}`;
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }

    if (Date.now() + intervalMs > deadline) {
      break;
    }
    await sleep(intervalMs);
  }

  throw new Error(`Timed out waiting for API readiness: ${lastError}`);
}

export async function runDeploySmoke({
  apiUrl,
  webUrl,
  expectedSha,
  waitOnly = false,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  intervalMs = DEFAULT_INTERVAL_MS,
  fetchImpl = fetch,
}) {
  const ready = await waitForReadySha({
    apiUrl,
    expectedSha,
    timeoutMs,
    intervalMs,
    fetchImpl,
  });

  if (waitOnly) {
    return { ready };
  }

  const baseApi = apiUrl.replace(/\/+$/, "");

  const liveRes = await fetchImpl(`${baseApi}/health/live`);
  if (!liveRes.ok) {
    throw new Error(`/health/live returned HTTP ${String(liveRes.status)}`);
  }

  const openApiRes = await fetchImpl(`${baseApi}/v1/openapi.json`);
  if (!openApiRes.ok) {
    throw new Error(`/v1/openapi.json returned HTTP ${String(openApiRes.status)}`);
  }

  const unauthMeRes = await fetchImpl(`${baseApi}/v1/me`);
  if (unauthMeRes.status !== 401) {
    throw new Error(
      `Expected unauthenticated /v1/me to return 401, got ${String(unauthMeRes.status)}`,
    );
  }

  if (webUrl) {
    const baseWeb = webUrl.replace(/\/+$/, "");
    const webRes = await fetchImpl(`${baseWeb}/`);
    if (!webRes.ok) {
      throw new Error(`Web landing returned HTTP ${String(webRes.status)}`);
    }
    const xfo = webRes.headers.get("x-frame-options");
    const csp = webRes.headers.get("content-security-policy") ?? "";
    if (xfo !== "DENY") {
      throw new Error(`Expected X-Frame-Options DENY, got "${String(xfo)}"`);
    }
    if (!csp.includes("frame-ancestors 'none'") || csp.includes("'unsafe-eval'")) {
      throw new Error(`Unexpected production CSP header: "${csp}"`);
    }
  }

  return { ready, smokePassed: true };
}

function parseCliArgs(argv) {
  const out = { waitOnly: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--wait-only") {
      out.waitOnly = true;
    } else if (arg === "--api-url" && argv[i + 1]) {
      out.apiUrl = argv[++i];
    } else if (arg === "--web-url" && argv[i + 1]) {
      out.webUrl = argv[++i];
    } else if (arg === "--expected-sha" && argv[i + 1]) {
      out.expectedSha = argv[++i];
    } else if (arg === "--timeout-ms" && argv[i + 1]) {
      out.timeoutMs = Number.parseInt(argv[++i], 10);
    }
  }
  return out;
}

const isEntrypoint = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isEntrypoint) {
  const args = parseCliArgs(process.argv.slice(2));
  if (!args.apiUrl) {
    console.error(
      "Usage: node scripts/deploy-smoke.mjs --api-url <url> [--web-url <url>] [--expected-sha <sha>] [--wait-only] [--timeout-ms <ms>]",
    );
    process.exit(1);
  }
  runDeploySmoke(args)
    .then((res) => {
      console.log(JSON.stringify(res));
    })
    .catch((err) => {
      console.error(err instanceof Error ? err.message : String(err));
      process.exit(1);
    });
}
