import { convexTest } from "convex-test";
import { vi } from "vitest";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import schema from "../../convex/schema";

export const modules = import.meta.glob("../../convex/**/*.ts");

export const TODAY = "2026-06-10";

export const ENV = {
  ADMIN_EMAILS: "admin@lendloop.test",
  N8N_LOAN_EVENTS_URL: "https://n8n.lendloop.test/webhook/lendloop-loan-events",
  OUTBOUND_SIGNING_SECRET: "outbound-test-secret",
  INBOUND_SIGNING_SECRET: "inbound-test-secret",
};

/** Fresh in-memory backend with the clock pinned to midday on TODAY (UTC). */
export function setupBackend(env: Partial<typeof ENV> = { ADMIN_EMAILS: ENV.ADMIN_EMAILS }) {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(`${TODAY}T12:00:00Z`));
  for (const key of Object.keys(ENV)) delete process.env[key];
  Object.assign(process.env, env);
  return convexTest(schema, modules);
}

export type Backend = ReturnType<typeof setupBackend>;

export async function signIn(t: Backend, name: string, email: string) {
  const as = t.withIdentity({ name, email, subject: email });
  const id = (await as.mutation(api.users.store, {})) as Id<"users">;
  return { as, id };
}

/** Owner Ada with a drill, borrower Ben, bystander Cy and admin Alex. */
export async function seed(t: Backend) {
  const ada = await signIn(t, "Ada Lovelace", "ada@lendloop.test");
  const ben = await signIn(t, "Ben Okafor", "ben@lendloop.test");
  const cy = await signIn(t, "Cy Young", "cy@lendloop.test");
  const admin = await signIn(t, "Alex Admin", "admin@lendloop.test");
  const drillId = await ada.as.mutation(api.tools.create, {
    name: "Cordless drill",
    category: "power_tools",
    condition: "good",
    description: "Two batteries.",
  });
  return { ada, ben, cy, admin, drillId };
}

export function day(offset: number): string {
  const d = new Date(`${TODAY}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}
