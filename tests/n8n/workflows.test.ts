import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(__dirname, "../..");
const DIR = join(ROOT, "n8n/workflows");

type N8nNode = {
  name: string;
  type: string;
  parameters: Record<string, unknown>;
  retryOnFail?: boolean;
};
type Workflow = {
  name: string;
  nodes: N8nNode[];
  connections: Record<string, { main: { node: string }[][] }>;
};

const files = readdirSync(DIR).filter((f) => f.endsWith(".json"));
const workflows = files.map((f) => ({
  file: f,
  raw: readFileSync(join(DIR, f), "utf8"),
  wf: JSON.parse(readFileSync(join(DIR, f), "utf8")) as Workflow,
}));

describe("exported n8n workflows", () => {
  it("are in sync with n8n/code (run `npm run n8n:build` after editing a code node)", () => {
    expect(() =>
      execFileSync("node", [join(ROOT, "n8n/build-workflows.mjs"), "--check"], { stdio: "pipe" }),
    ).not.toThrow();
  });

  it("include the three expected workflows", () => {
    expect(workflows.map((w) => w.wf.name).sort()).toEqual([
      "LendLoop - Daily overdue reminders",
      "LendLoop - Error handler",
      "LendLoop - Loan request notification",
    ]);
  });

  it.each(workflows)("$file only connects nodes that exist", ({ wf }) => {
    const names = new Set(wf.nodes.map((n) => n.name));
    for (const [from, { main }] of Object.entries(wf.connections)) {
      expect(names.has(from)).toBe(true);
      for (const branch of main) for (const to of branch) expect(names.has(to.node)).toBe(true);
    }
  });

  it.each(workflows)("$file contains no secrets or hard-coded hosts", ({ raw, wf }) => {
    expect(raw).not.toMatch(/[0-9a-f]{32,}/i); // no hex keys
    expect(raw).not.toMatch(/sk_(live|test)_|pk_(live|test)_/);
    expect(raw).not.toMatch(/\.convex\.(site|cloud)/);
    for (const node of wf.nodes.filter((n) => n.type === "n8n-nodes-base.httpRequest")) {
      expect(node.parameters.url).toMatch(/^=\{\{ \$env\.LENDLOOP_CONVEX_SITE_URL \}\}\//);
    }
    expect(
      (raw.match(/\$env\.LENDLOOP_[A-Z_]+/g) ?? []).every((v) =>
        [
          "$env.LENDLOOP_CONVEX_SITE_URL",
          "$env.LENDLOOP_OUTBOUND_SIGNING_SECRET",
          "$env.LENDLOOP_INBOUND_SIGNING_SECRET",
        ].includes(v),
      ),
    ).toBe(true);
  });

  it.each(workflows)("$file retries every call to Convex", ({ wf }) => {
    for (const node of wf.nodes.filter((n) => n.type === "n8n-nodes-base.httpRequest")) {
      expect(node.retryOnFail).toBe(true);
    }
  });
});
