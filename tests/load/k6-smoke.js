import http from "k6/http";
import { check, sleep } from "k6";

export const options = {
  stages: [
    { duration: "15s", target: 50 },
    { duration: "30s", target: 50 },
    { duration: "15s", target: 0 },
  ],
  thresholds: {
    http_req_failed: ["rate<0.005"],
    http_req_duration: ["p(95)<300"],
  },
};

const API_URL = __ENV.API_URL || "http://localhost:4000";
const AUTH_TOKEN = __ENV.AUTH_TOKEN || "";

export default function () {
  const readyRes = http.get(`${API_URL}/health/ready`);
  check(readyRes, { "ready status 200": (r) => r.status === 200 });

  if (AUTH_TOKEN) {
    const headers = { Authorization: `Bearer ${AUTH_TOKEN}` };
    const exploreRes = http.get(`${API_URL}/v1/feed?scope=explore`, { headers });
    check(exploreRes, { "explore feed status 200": (r) => r.status === 200 });

    const followingRes = http.get(`${API_URL}/v1/feed?scope=following`, { headers });
    check(followingRes, { "following feed status 200": (r) => r.status === 200 });
  }

  sleep(0.5);
}
