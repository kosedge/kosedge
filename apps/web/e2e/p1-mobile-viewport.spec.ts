import { expect, test } from "@playwright/test";

test.describe("P1 mobile 375px", () => {
  test.use({ viewport: { width: 375, height: 667 } });

  test("NBA record is not yet tracked, not unknown sport", async ({ page }) => {
    await page.goto("/record/nba");
    await expect(
      page.getByRole("heading", { name: "Not yet tracked" }),
    ).toBeVisible();
    await expect(page.getByText("Unknown sport token")).toHaveCount(0);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > 375 + 1,
    );
    expect(overflow).toBe(false);
  });

  test("edge board mobile drawer is keyboard accessible", async ({ page }) => {
    await page.goto("/edge-board/ncaam");
    const open = page.getByRole("button", { name: "Open menu" });
    await expect(open).toBeVisible();
    await open.click();
    const dialog = page.getByRole("dialog", { name: "Pro menu" });
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(open).toBeFocused();
  });
});
