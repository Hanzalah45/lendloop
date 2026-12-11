// Builds the importable n8n workflow JSON files from the Code node sources in ./code.
// Keeping the JavaScript in real files lets us lint and unit test it; the JSON in
// ./workflows is the export a reviewer imports into n8n.
//
//   node n8n/build-workflows.mjs          write ./workflows/*.json
//   node n8n/build-workflows.mjs --check  fail if ./workflows is out of date (CI)

import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const code = (name) => readFileSync(join(root, "code", `${name}.js`), "utf8");

/** Stable ids so rebuilding does not produce a diff. */
const stableId = (seed) => {
  const h = createHash("sha256").update(seed).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
};

const CONVEX = "={{ $env.LENDLOOP_CONVEX_SITE_URL }}";
const RETRY = { retryOnFail: true, maxTries: 3, waitBetweenTries: 5000 };

function node(workflow, name, type, typeVersion, position, parameters, extra = {}) {
  return {
    id: stableId(`${workflow}/${name}`),
    name,
    type,
    typeVersion,
    position,
    parameters,
    ...extra,
  };
}

const codeNode = (wf, name, file, position, extra) =>
  node(wf, name, "n8n-nodes-base.code", 2, position, { jsCode: code(file) }, extra);

function signedPost(wf, name, path, position) {
  return node(
    wf,
    name,
    "n8n-nodes-base.httpRequest",
    4.2,
    position,
    {
      method: "POST",
      url: `${CONVEX}${path}`,
      sendHeaders: true,
      headerParameters: {
        parameters: [
          { name: "Content-Type", value: "application/json" },
          { name: "X-LendLoop-Signature", value: "={{ $json.signature }}" },
          { name: "X-LendLoop-Timestamp", value: "={{ $json.timestamp }}" },
        ],
      },
      sendBody: true,
      contentType: "raw",
      rawContentType: "application/json",
      body: "={{ $json.raw }}",
      options: {
        timeout: 10000,
        response: { response: { fullResponse: true, responseFormat: "text" } },
      },
    },
    RETRY,
  );
}

const link = (to, index = 0) => ({ node: to, type: "main", index });

function chain(...names) {
  const out = {};
  for (let i = 0; i < names.length - 1; i++) out[names[i]] = { main: [[link(names[i + 1])]] };
  return out;
}

const SETTINGS = {
  executionOrder: "v1",
  saveDataErrorExecution: "all",
  saveDataSuccessExecution: "none",
  callerPolicy: "workflowsFromSameOwner",
  // `errorWorkflow` is set after import, because n8n assigns the error handler's id then.
  // See README > n8n setup.
};

function workflow(name, nodes, connections) {
  return { name, nodes, connections, settings: SETTINGS, pinData: {}, active: false, tags: [] };
}

// 1. Loan request notification --------------------------------------------------------
const W1 = "loan-notification";
const loanNotification = workflow(
  "LendLoop - Loan request notification",
  [
    node(
      W1,
      "Loan event webhook",
      "n8n-nodes-base.webhook",
      2,
      [0, 300],
      {
        httpMethod: "POST",
        path: "lendloop-loan-events",
        responseMode: "responseNode",
        options: {},
      },
      { webhookId: stableId(`${W1}/webhook`) },
    ),
    codeNode(W1, "Verify signature", "verify-loan-event", [220, 300]),
    node(W1, "Signature valid?", "n8n-nodes-base.if", 2, [440, 300], {
      conditions: {
        options: { caseSensitive: true, leftValue: "", typeValidation: "strict" },
        conditions: [
          {
            id: stableId(`${W1}/if/valid`),
            leftValue: "={{ $json.valid }}",
            rightValue: true,
            operator: { type: "boolean", operation: "true", singleValue: true },
          },
        ],
        combinator: "and",
      },
      options: {},
    }),
    codeNode(W1, "Deliver notification", "compose-loan-message", [660, 200]),
    node(W1, "Respond OK", "n8n-nodes-base.respondToWebhook", 1.1, [880, 200], {
      respondWith: "json",
      responseBody: "={{ { ok: true, idempotencyKey: $json.idempotencyKey } }}",
      options: { responseCode: 200 },
    }),
    node(W1, "Respond unauthorized", "n8n-nodes-base.respondToWebhook", 1.1, [660, 420], {
      respondWith: "json",
      responseBody: "={{ { ok: false, error: $json.reason } }}",
      options: { responseCode: 401 },
    }),
  ],
  {
    "Loan event webhook": { main: [[link("Verify signature")]] },
    "Verify signature": { main: [[link("Signature valid?")]] },
    "Signature valid?": { main: [[link("Deliver notification")], [link("Respond unauthorized")]] },
    "Deliver notification": { main: [[link("Respond OK")]] },
  },
);

// 2. Daily overdue reminders ----------------------------------------------------------
const W2 = "overdue-reminders";
const overdueReminders = workflow(
  "LendLoop - Daily overdue reminders",
  [
    node(W2, "Every day at 09:00", "n8n-nodes-base.scheduleTrigger", 1.2, [0, 300], {
      rule: { interval: [{ field: "cronExpression", expression: "0 9 * * *" }] },
    }),
    // Lets you run the reminders on demand (n8n UI or `n8n execute`) without waiting for 09:00.
    node(W2, "Run manually", "n8n-nodes-base.manualTrigger", 1, [0, 480], {}),
    codeNode(W2, "Build overdue query", "overdue-request-body", [200, 300]),
    codeNode(W2, "Sign query", "sign-request", [400, 300]),
    signedPost(W2, "Fetch overdue loans", "/automation/overdue-loans", [600, 300]),
    codeNode(W2, "Verify response and split", "verify-overdue-response", [800, 300]),
    codeNode(W2, "Send reminder", "send-reminder", [1000, 300]),
    codeNode(W2, "Sign write-back", "sign-request", [1200, 300]),
    signedPost(W2, "Record reminder in Convex", "/automation/reminders", [1400, 300]),
  ],
  {
    ...chain(
      "Every day at 09:00",
      "Build overdue query",
      "Sign query",
      "Fetch overdue loans",
      "Verify response and split",
      "Send reminder",
      "Sign write-back",
      "Record reminder in Convex",
    ),
    "Run manually": { main: [[link("Build overdue query")]] },
  },
);

// 3. Error handler ---------------------------------------------------------------------
const W3 = "error-handler";
const errorHandler = workflow(
  "LendLoop - Error handler",
  [
    node(W3, "On workflow error", "n8n-nodes-base.errorTrigger", 1, [0, 300], {}),
    codeNode(W3, "Build error report", "error-report-body", [220, 300]),
    codeNode(W3, "Sign report", "sign-request", [440, 300]),
    signedPost(W3, "Report to Convex", "/automation/errors", [660, 300]),
  ],
  chain("On workflow error", "Build error report", "Sign report", "Report to Convex"),
);

const outputs = {
  "loan-request-notification.json": loanNotification,
  "overdue-reminders.json": overdueReminders,
  "error-handler.json": errorHandler,
};

const check = process.argv.includes("--check");
const outDir = join(root, "workflows");
mkdirSync(outDir, { recursive: true });
let stale = false;

for (const [file, wf] of Object.entries(outputs)) {
  const path = join(outDir, file);
  const next = `${JSON.stringify(wf, null, 2)}\n`;
  if (check) {
    let current = "";
    try {
      current = readFileSync(path, "utf8");
    } catch {}
    if (current !== next) {
      console.error(`${file} is out of date. Run: npm run n8n:build`);
      stale = true;
    }
  } else {
    writeFileSync(path, next);
    console.log(`wrote n8n/workflows/${file}`);
  }
}

if (stale) process.exit(1);
