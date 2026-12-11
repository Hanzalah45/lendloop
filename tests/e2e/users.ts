import { clerk } from "@clerk/testing/playwright";
import type { Page } from "@playwright/test";

export const TEST_USERS = {
  lender: { email: "lender+clerk_test@example.com", firstName: "Lena", lastName: "Lender" },
  borrower: { email: "borrower+clerk_test@example.com", firstName: "Bo", lastName: "Borrower" },
} as const;

export type TestUser = keyof typeof TEST_USERS;

/** Signs in through Clerk's testing helpers, then opens `path`. */
export async function signInAs(page: Page, who: TestUser, path: string) {
  await page.goto("/");
  // Switching users in the same page needs the previous session closed first.
  await clerk.signOut({ page });
  await clerk.signIn({ page, emailAddress: TEST_USERS[who].email });
  await page.goto(path);
}

/** A date `days` from today in the browser's local time, as the date inputs expect it. */
export function isoDay(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
