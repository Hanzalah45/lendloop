import { createClerkClient } from "@clerk/backend";
import { clerkSetup } from "@clerk/testing/playwright";
import { test as setup } from "@playwright/test";
import { TEST_USERS } from "./users";

setup.describe.configure({ mode: "serial" });

// Clerk's testing token lets the browser through bot protection during tests.
setup("clerk testing token", async () => {
  await clerkSetup();
});

// The two test accounts are created once and reused. Emails with "+clerk_test"
// never receive real mail and only work on Clerk development instances.
setup("test users exist", async () => {
  const secretKey = process.env.CLERK_SECRET_KEY;
  if (!secretKey) throw new Error("CLERK_SECRET_KEY is required for the browser tests.");
  const clerk = createClerkClient({ secretKey });

  for (const user of Object.values(TEST_USERS)) {
    const existing = await clerk.users.getUserList({ emailAddress: [user.email] });
    if (existing.data.length > 0) continue;
    await clerk.users.createUser({
      emailAddress: [user.email],
      firstName: user.firstName,
      lastName: user.lastName,
      skipPasswordRequirement: true,
    });
  }
});
