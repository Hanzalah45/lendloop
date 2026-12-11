import { expect, test } from "@playwright/test";

test.describe("public page", () => {
  test("shows the pitch, the search and a way to sign in", async ({ page }) => {
    await page.goto("/");

    await expect(page.getByRole("heading", { level: 1 })).toContainText("Borrow what you need");
    await expect(page.getByLabel("Search tools")).toBeVisible();
    await expect(page.getByRole("button", { name: "Sign in to lend or borrow" })).toBeVisible();
  });

  test("lists tools by name and category only, with no owner details", async ({ page }) => {
    await page.goto("/");
    const shelf = page.locator("section", {
      has: page.getByRole("heading", { name: "Recently listed" }),
    });

    await expect(shelf).toBeVisible();
    await expect(shelf).not.toContainText("@");
    await expect(shelf).not.toContainText("Your listing");
  });

  test("sends signed-out visitors away from signed-in pages", async ({ page }) => {
    await page.goto("/listings");
    await expect(page).not.toHaveURL(/\/listings$/);
  });
});
