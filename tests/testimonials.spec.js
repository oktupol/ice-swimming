// The testimonial cards (src/js/testimonials.js): a row to swipe through on phones, a grid
// above that, and the full quote in a popover.

const { test, expect } = require('@playwright/test');

test('die Stimmen sind auf dem Handy eine Wischreihe, sonst ein Raster', async ({
    page,
    isMobile,
}) => {
    await page.goto('/#schwimmtraining');
    const list = page.locator('#schwimmtraining .testimonial-list');
    const overflows = await list.evaluate((el) => el.scrollWidth > el.clientWidth + 1);
    expect(overflows).toBe(isMobile);

    // Only the row itself may scroll sideways, never the page.
    const pageOverflows = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(pageOverflows).toBe(false);
});

test('die letzte Karte ist per Tastatur erreichbar und öffnet das ganze Zitat', async ({
    page,
}) => {
    await page.goto('/#schwimmtraining');
    const card = page.locator('#schwimmtraining .testimonial-card').last();
    await card.focus();
    await expect(card).toBeInViewport({ ratio: 0.9 });

    await page.keyboard.press('Enter');
    const popover = page.locator('.testimonial-popover:popover-open');
    await expect(popover).toBeInViewport({ ratio: 1 });
    await page.keyboard.press('Escape');
    await expect(popover).toHaveCount(0);
});
