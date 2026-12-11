import { expect, test } from "@playwright/test";
import { isoDay, signInAs } from "./users";

// One loan from start to finish. The steps share a tool, so they run in order.
test.describe.configure({ mode: "serial" });

const toolName = `E2E drill ${Date.now()}`;

test("lender sees field and photo errors, then lists a tool with a photo", async ({ page }) => {
  await signInAs(page, "lender", "/listings");
  await page.getByRole("button", { name: "List a tool" }).first().click();
  const dialog = page.getByRole("dialog");

  await dialog.getByRole("button", { name: "List tool" }).click();
  await expect(dialog.getByText("Give the tool a name.")).toBeVisible();
  await expect(dialog.getByLabel("Name")).toHaveAttribute("aria-invalid", "true");

  const photo = dialog.locator('input[type="file"]');
  await photo.setInputFiles("tests/e2e/fixtures/not-a-photo.txt");
  await expect(dialog.getByText("Use a JPG, PNG or WebP photo.")).toBeVisible();
  await photo.setInputFiles("tests/e2e/fixtures/tool-photo.png");
  await expect(dialog.getByText("Use a JPG, PNG or WebP photo.")).toHaveCount(0);

  await dialog.getByLabel("Name").fill(toolName);
  await dialog.getByLabel("Category").selectOption({ label: "Power tools" });
  await dialog.getByLabel("Short description").fill("Two batteries. Created by the browser tests.");
  await dialog.getByRole("button", { name: "List tool" }).click();

  await expect(dialog.getByRole("heading", { name: `${toolName} is on the shelf` })).toBeVisible();
  await dialog.getByRole("button", { name: "Close" }).click();

  // Editing keeps the photo and saves the change.
  const row = page.getByRole("listitem").filter({ hasText: toolName });
  await row.getByRole("button", { name: "Edit" }).click();
  await page.getByRole("dialog").getByLabel("Condition").selectOption({ label: "Fair" });
  await page.getByRole("dialog").getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText(`Saved changes to ${toolName}.`)).toBeVisible();
  await expect(row).toContainText("Fair");
});

test("borrower sees date errors under each field, then sends a request", async ({ page }) => {
  await signInAs(page, "borrower", "/tools");
  await page.getByLabel("Search tools").fill(toolName);
  await page.getByRole("link", { name: toolName }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: toolName })).toBeVisible();
  // The uploaded photo is served from Convex storage and actually loads.
  const img = page.getByRole("img", { name: toolName }).first();
  await expect(img).toBeVisible();
  await expect
    .poll(() => img.evaluate((el) => (el as HTMLImageElement).naturalWidth))
    .toBeGreaterThan(0);

  await page.getByRole("button", { name: "Request to borrow" }).click();
  await expect(page.getByText("Pick a start date.")).toBeVisible();
  await expect(page.getByText("Pick a return date.")).toBeVisible();

  await page.getByLabel("From").fill(isoDay(3));
  await page.getByLabel("Until").fill(isoDay(1));
  await expect(page.getByText("The return date must be on or after the start date.")).toBeVisible();

  await page.getByLabel("Until").fill(isoDay(4));
  await page.getByRole("button", { name: "Request to borrow" }).click();
  await expect(
    page.getByRole("dialog").getByRole("heading", { name: "Request sent" }),
  ).toBeVisible();
});

test("lender approves the request", async ({ page }) => {
  await signInAs(page, "lender", "/incoming");
  const row = page.getByRole("listitem").filter({ hasText: toolName });

  await row.getByRole("button", { name: "Approve" }).click();
  await expect(page.getByText(/^Approved\./)).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: toolName })).toContainText("Approved");
});

test("borrower sees the approved loan and cannot open the admin page", async ({ page }) => {
  await signInAs(page, "borrower", "/requests");
  await expect(page.getByRole("listitem").filter({ hasText: toolName })).toContainText("Approved");

  await page.goto("/admin");
  await expect(page.getByText("Admins only")).toBeVisible();
});

test("lender removes the test tool after confirming", async ({ page }) => {
  await signInAs(page, "lender", "/incoming");
  await page
    .getByRole("listitem")
    .filter({ hasText: toolName })
    .getByRole("button", { name: "Mark returned" })
    .click();
  await expect(page.getByText(`The ${toolName} is back and available again.`)).toBeVisible();

  await page.goto("/listings");
  await page
    .getByRole("listitem")
    .filter({ hasText: toolName })
    .getByRole("button", { name: "Remove" })
    .click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: toolName })).toHaveCount(0);
});
