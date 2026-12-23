// Former page addresses (src/utils/redirects.js) lead to the pages that replaced them.

const { test, expect } = require('@playwright/test');
const redirects = require('../src/utils/redirects');

for (const [from, target] of Object.entries(redirects)) {
    test(`/${from}.html leitet auf /${target} weiter`, async ({ page }) => {
        await page.goto(`/${from}.html`);
        await page.waitForURL(new RegExp(`/${target}$`));
        await expect(page.locator('main h2').first()).toBeVisible();
        await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
            'href',
            `https://aqualign.de/${target}`,
        );
    });
}
