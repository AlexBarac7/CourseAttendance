/* global __ENV */
import http from "k6/http";
import exec from "k6/execution";
import { Counter } from "k6/metrics";

const created = new Counter("created");
const repeats = new Counter("repeats");

export const options = {
  scenarios: {
    retries: {
      executor: "constant-arrival-rate",
      rate: 20,
      timeUnit: "1s",
      duration: "10s",
      preAllocatedVUs: 20,
    },
  },
  thresholds: {
    http_reqs: ["count==200"],
    http_req_failed: ["rate==0"],
    created: ["count==1"],
    repeats: ["count==199"],
  },
};

export default function run() {
  if (exec.scenario.iterationInTest >= 200) return;
  const result = http.post(
    "http://127.0.0.1:3100" + __ENV.ENDPOINT,
    JSON.stringify({ code: __ENV.ATTENDANCE_CODE, attemptId: __ENV.ATTEMPT_ID }),
    {
      headers: { "Content-Type": "application/json", Cookie: __ENV.STUDENT_COOKIE },
    },
  );
  created.add(Number(result.status === 201));
  repeats.add(Number(result.status === 200));
}
