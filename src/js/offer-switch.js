'use strict';

/**
 * @file Switches between the two offer pages, Schwimmtraining and Eisbaden,
 * without loading a new document. Both are complete pages of their own, so the
 * links between them work without this module; it only spares the reader the
 * flash of a page load and lets the hero cross-fade.
 *
 * The other page is fetched in advance. Following a link to it swaps the page's
 * `<section>` and metadata, toggles the `cold` class on `<body>` and moves the
 * URL along through the History API. If the fetch failed, the browser simply
 * follows the link.
 *
 * The current offer is also remembered in sessionStorage. The inline scripts of
 * index.ejs and partials/_stored-offer.ejs read it: `/` redirects to that offer,
 * and the content pages take on its palette.
 */

/**
 * The sessionStorage key holding the last visited offer.
 * @type {string}
 */
const STORAGE_KEY = 'aqualign-mode';

/**
 * What each offer page announces to screen readers once it is shown, by the
 * offer's name — which is also its path and the id of its `<section>`.
 * @type {{[offer: string]: string}}
 */
const ANNOUNCEMENTS = {
    schwimmtraining: 'Schwimmtraining wird angezeigt',
    eiswasser: 'Eiswasser wird angezeigt',
};

/**
 * The parts of the `<head>` that differ between the offers. Both pages come
 * from the same partials, so these match the same elements in the same order.
 * @type {string}
 */
const HEAD_SELECTOR = [
    'title',
    'meta[name="description"]',
    'meta[property^="og:"]',
    'link[rel="canonical"]',
    'script[type="application/ld+json"]',
].join(',');

/**
 * The swappable parts of an offer page.
 * @typedef {object} Offer
 * @property {HTMLElement} section The page's content.
 * @property {Element[]} head The elements matching {@link HEAD_SELECTOR}.
 */

/**
 * Names the offer a URL leads to.
 * @param {URL|Location} url The URL to look at.
 * @returns {string|null} The offer's name, or `null` for any other page.
 */
const offerAt = (url) => {
    const name = url.pathname.slice(1).replace(/\.html$/, '');
    return url.origin === window.location.origin && Object.hasOwn(ANNOUNCEMENTS, name)
        ? name
        : null;
};

/**
 * Collects the swappable parts of an offer page.
 * @param {Document} doc The document of the page.
 * @param {string} name The offer it shows.
 * @returns {Offer} Its parts.
 */
const readOffer = (doc, name) => ({
    section: doc.getElementById(name),
    head: [...doc.head.querySelectorAll(HEAD_SELECTOR)],
});

/**
 * Remembers the offer for the rest of the session. Storage can be unavailable
 * (blocked site data); then `/` just leads to its default.
 * @param {string} name The offer to store.
 * @returns {void}
 */
const storeOffer = (name) => {
    try {
        window.sessionStorage.setItem(STORAGE_KEY, name);
    } catch {
        // Storage unavailable — nothing to remember it in.
    }
};

/**
 * Wires up the in-place switching on an offer page.
 * @param {string} initial The offer the document was loaded with.
 * @returns {void}
 */
const initOfferSwitch = (initial) => {
    /** @type {string} The offer currently on the page. */
    let current = initial;
    /** @type {string} The other one. */
    const other = Object.keys(ANNOUNCEMENTS).find((name) => name !== initial);
    /** @type {{[offer: string]: Offer}} The offers available for swapping. */
    const offers = { [initial]: readOffer(document, initial) };

    /**
     * Fetches the other offer page and keeps its parts. Failures are ignored:
     * without the parts, its links are followed as ordinary links.
     * @returns {Promise<void>} Settles once the page is available, or not.
     */
    const loadOther = async () => {
        try {
            const response = await fetch(`/${other}`);
            if (!response.ok) return;
            const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
            const offer = readOffer(doc, other);
            if (offer.section && offer.head.length === offers[initial].head.length) {
                offers[other] = offer;
            }
        } catch {
            // Offline or interrupted — the links still work.
        }
    };

    /**
     * Puts an offer on the page in place of the current one. The URL is left to
     * the caller.
     * @param {string} name The offer to show. Has to be in `offers`.
     * @returns {void}
     */
    const show = (name) => {
        const from = offers[current];
        const to = offers[name];
        current = name;

        from.section.replaceWith(to.section);
        from.head.forEach((element, index) => element.replaceWith(to.head[index]));
        // gallery.js and testimonials.js enhance the section on its first appearance.
        to.section.dispatchEvent(new CustomEvent('offershown', { bubbles: true }));

        document.body.classList.toggle('cold', name === 'eiswasser');
        document.querySelectorAll('.switch .label').forEach((label) => {
            if (offerAt(new URL(label.href)) === name) {
                label.setAttribute('aria-current', 'page');
            } else {
                label.removeAttribute('aria-current');
            }
        });
        document
            .querySelector('.switch .slider')
            .setAttribute('href', `/${Object.keys(ANNOUNCEMENTS).find((key) => key !== name)}`);

        storeOffer(name);
        document.querySelector('#offer-announcement').textContent = ANNOUNCEMENTS[name];
    };

    /**
     * Moves keyboard focus to the new content: the link that was followed may
     * have been removed with the old one, which would drop focus to the body.
     * @returns {void}
     */
    const focusSection = () => {
        const { section } = offers[current];
        // tabindex="-1" makes the section focusable without adding it to the tab order.
        section.setAttribute('tabindex', '-1');
        section.focus({ preventScroll: true });
    };

    document.addEventListener('click', (event) => {
        const link = event.target.closest('a[href]');
        const plainClick =
            event.button === 0 &&
            !(event.ctrlKey || event.metaKey || event.shiftKey || event.altKey);
        if (!link || !plainClick || event.defaultPrevented) return;

        const name = offerAt(new URL(link.href));
        if (!name || !offers[name]) return;

        event.preventDefault();
        if (name !== current) {
            window.history.pushState(null, '', link.href);
            show(name);
            // The switch stays where it is, and so does the focus on it.
            if (!link.closest('.switch')) focusSection();
        }
        // The content is swapped wholesale, so the old scroll position is meaningless.
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    });

    window.addEventListener('popstate', () => {
        const name = offerAt(window.location);
        if (!name || name === current) return;
        if (!offers[name]) {
            window.location.reload();
            return;
        }
        show(name);
        focusSection();
    });

    storeOffer(initial);
    loadOther();
};

/** @type {string|null} The offer this document shows, if it is an offer page. */
const initialOffer = offerAt(window.location);
if (initialOffer && document.getElementById(initialOffer)) initOfferSwitch(initialOffer);
