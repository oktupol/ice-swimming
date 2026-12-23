// The two offer pages, /schwimmtraining and /eiswasser: the redirect from `/`, the switch in
// their hero (partials/_hero-header.ejs), and switching in place (src/js/offer-switch.js).

const { test, expect } = require('@playwright/test');

const ORIGIN = 'https://aqualign.de';

/** Asserts every visible trace of an offer at once, so a half-applied switch fails loudly. */
async function expectOffer(page, offer) {
    const cold = offer === 'eiswasser';
    await expect(page).toHaveURL(new RegExp(`:\\d+/${offer}$`));
    await expect(page.locator('main > section')).toHaveCount(1);
    await expect(page.locator(`#${offer}`)).toBeVisible();
    await expect(page.locator('body')).toHaveClass(cold ? 'cold' : '');
    await expect(page).toHaveTitle(cold ? /Eisbaden/ : /^Schwimmtraining/);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
        'href',
        `${ORIGIN}/${offer}`,
    );
    await expect(page.locator('.switch [aria-current="page"]')).toHaveCount(1);
    await expect(page.locator('.switch [aria-current="page"]')).toHaveAttribute(
        'href',
        `/${offer}`,
    );
    await expect(page.locator('.switch .slider')).toHaveAttribute(
        'href',
        cold ? '/schwimmtraining' : '/eiswasser',
    );

    // The thumb of the switch sits on the side of the current offer.
    const side = () =>
        page.locator('.switch .slider').evaluate((slider) => {
            const track = slider.getBoundingClientRect();
            const thumb = slider.firstElementChild.getBoundingClientRect();
            return Math.sign(thumb.x + thumb.width / 2 - (track.x + track.width / 2));
        });
    await expect.poll(side).toBe(cold ? 1 : -1);
}

/** Opens an offer page and waits until the other one has been fetched for swapping. */
async function open(page, offer) {
    const other = offer === 'eiswasser' ? 'schwimmtraining' : 'eiswasser';
    const prefetch = page.waitForResponse((response) => response.url().endsWith(`/${other}`));
    await page.goto(`/${offer}`);
    await (await prefetch).finished();
    await page.evaluate(() => {
        window.__sameDocument = true;
    });
}

const slider = (page) => page.locator('.switch .slider');
const label = (page, offer) => page.locator(`.switch .label[href="/${offer}"]`);
const sameDocument = (page) => page.evaluate(() => window.__sameDocument === true);
const scrollY = (page) => page.evaluate(() => window.scrollY);

test('/ führt ohne Vorgeschichte zum Schwimmtraining', async ({ page }) => {
    await page.goto('/');
    await expectOffer(page, 'schwimmtraining');
});

test('/ führt zum zuletzt gewählten Angebot', async ({ page }) => {
    await open(page, 'schwimmtraining');
    await slider(page).click();
    await expectOffer(page, 'eiswasser');

    await page.goto('/');
    await expectOffer(page, 'eiswasser');

    await page.goto('/ueber-aqualign');
    // The logo link of the compact header.
    await page.locator('header h1 a').click();
    await expectOffer(page, 'eiswasser');
    // The redirect leaves no entry of its own that Back would bounce off.
    await page.goBack();
    await expect(page).toHaveURL(/\/ueber-aqualign$/);
});

test('alte Links mit Hash führen zum jeweiligen Angebot', async ({ page }) => {
    await page.goto('/#eisbaden');
    await expectOffer(page, 'eiswasser');
    await page.goto('/#schwimmtraining');
    await expectOffer(page, 'schwimmtraining');
});

test('der Schalter wechselt ohne Seitenaufruf', async ({ page }) => {
    await open(page, 'schwimmtraining');
    await expectOffer(page, 'schwimmtraining');

    await slider(page).click();
    await expectOffer(page, 'eiswasser');
    await expect(page.locator('#offer-announcement')).toHaveText('Eiswasser wird angezeigt');

    await label(page, 'schwimmtraining').click();
    await expectOffer(page, 'schwimmtraining');
    await expect(page.locator('#offer-announcement')).toHaveText('Schwimmtraining wird angezeigt');
    await expect(label(page, 'schwimmtraining')).toBeFocused();
    expect(await sameDocument(page)).toBe(true);
});

test('getauschte Inhalte sind vollständig eingerichtet, auch nach mehrmaligem Wechsel', async ({
    page,
}) => {
    await open(page, 'schwimmtraining');
    for (const offer of ['eiswasser', 'schwimmtraining', 'eiswasser']) {
        await slider(page).click();
        await expectOffer(page, offer);
        await expect(page.locator('.gallery-wrapper')).toHaveCount(1);
        await expect(page.locator('.gallery-dots')).toHaveCount(1);
        await expect(page.locator('.testimonial-list')).toHaveCount(1);
    }
    await page.locator('.testimonial-card').first().click();
    await expect(page.locator('.testimonial-popover:popover-open')).toHaveCount(1);
    expect(await sameDocument(page)).toBe(true);
});

test('nach dem Wechsel entspricht der Kopf dem der direkt geladenen Seite', async ({ page }) => {
    const head = () =>
        page.evaluate(() =>
            [...document.head.querySelectorAll('title, meta, link[rel="canonical"], script')]
                .filter((el) => !el.src)
                .map((el) => el.outerHTML),
        );
    await page.goto('/eiswasser');
    const direct = await head();
    await open(page, 'schwimmtraining');
    await slider(page).click();
    await expectOffer(page, 'eiswasser');
    expect(await head()).toEqual(direct);
});

test('Zurück und Vorwärts wechseln zwischen den Angeboten', async ({ page }) => {
    await open(page, 'schwimmtraining');
    await slider(page).click();
    await expectOffer(page, 'eiswasser');
    await page.goBack();
    await expectOffer(page, 'schwimmtraining');
    await page.goForward();
    await expectOffer(page, 'eiswasser');
    expect(await sameDocument(page)).toBe(true);
});

test('der Link am Seitenende wechselt und landet oben im neuen Inhalt', async ({ page }) => {
    await open(page, 'schwimmtraining');
    await page.locator('.offer-crosslink a').click();
    await expectOffer(page, 'eiswasser');
    await expect(page.locator('#eiswasser')).toBeFocused();
    expect(await scrollY(page)).toBe(0);
    expect(await sameDocument(page)).toBe(true);
});

test('der Menülink wechselt, schließt das Menü und landet oben', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'Auf dem Desktop blenden die Angebotsseiten die Links aus');
    await open(page, 'schwimmtraining');
    await page.locator('label[for="navigation"]').click();
    await page.locator('#navigation-menu a[href="/eiswasser"]').click();
    await expectOffer(page, 'eiswasser');
    await expect(page.locator('#navigation-menu')).toBeHidden();
    await expect(page.locator('#eiswasser')).toBeFocused();
    expect(await scrollY(page)).toBe(0);
});

test('schlägt das Vorladen fehl, wird der Link normal geöffnet', async ({ page }) => {
    await page.route('**/eiswasser', (route) =>
        route.request().resourceType() === 'document' ? route.continue() : route.abort(),
    );
    await page.goto('/schwimmtraining');
    await slider(page).click();
    await expectOffer(page, 'eiswasser');
});

test('das Hauptmenü wiederholt den Schalter nur im Hamburger-Menü', async ({ page, isMobile }) => {
    const link = page.locator('#navigation-menu a[href="/eiswasser"]');
    for (const url of ['/schwimmtraining', '/eiswasser', '/ueber-aqualign']) {
        await page.goto(url);
        if (isMobile) await page.locator('label[for="navigation"]').click();
        await expect(link).toBeVisible({ visible: isMobile || url === '/ueber-aqualign' });
    }
});

test('Inhaltsseiten übernehmen das zuletzt gewählte Angebot', async ({ page }) => {
    await page.goto('/ueber-aqualign');
    await expect(page.locator('body')).not.toHaveClass(/\bcold\b/);
    await page.goto('/eiswasser');
    await page.goto('/ueber-aqualign');
    await expect(page.locator('body')).toHaveClass(/\bcold\b/);
});

test('beim Laden mit Eisbaden-Palette läuft keine Transition', async ({ page }) => {
    // Reduced motion shortens transitions but still starts them, so any would show up here.
    await page.addInitScript(() => {
        window.__transitions = [];
        const record = (e) => {
            // gallery.js marks the current dot after the first paint; that is not the palette.
            if (e.target.matches('.gallery-dot')) return;
            window.__transitions.push(`${e.target.tagName} ${e.propertyName}`);
        };
        addEventListener('transitionrun', record, true);
    });
    for (const url of ['/eiswasser', '/ueber-aqualign']) {
        await page.goto(url, { waitUntil: 'networkidle' });
        await expect(page.locator('body')).toHaveClass(/\bcold\b/);
        expect(await page.evaluate(() => window.__transitions)).toEqual([]);
    }
});

test('beide Angebote sind ohne JavaScript erreichbar', async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
    const page = await context.newPage();
    await page.goto('/');
    await page.waitForURL(/\/schwimmtraining$/);
    await label(page, 'eiswasser').click();
    await expect(page).toHaveURL(/\/eiswasser$/);
    await expect(page.locator('#eiswasser')).toBeVisible();
    await context.close();
});
