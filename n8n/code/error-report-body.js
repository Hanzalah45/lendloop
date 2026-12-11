// n8n Code node: "Build error report"
// Turns the Error Trigger output into a short report for Convex. Only names and the
// error message are sent, never the input data of the failed run.
const e = $input.first().json;
const execution = e.execution || {};
return [
  {
    json: {
      body: {
        executionId: String(execution.id || "unknown-" + Date.now()),
        workflow: (e.workflow && e.workflow.name) || "unknown workflow",
        node: execution.lastNodeExecuted || "unknown node",
        message: String((execution.error && execution.error.message) || "no message").slice(0, 300),
      },
    },
  },
];
