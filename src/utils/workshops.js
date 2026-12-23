// Dates of the Eisbaden workshops at the Hotel Terrassenhof: the weekend workshops (Fr–So, booked
// through the hotel) and single-day workshops (booked by e-mail). Keep the weekends in step with
// the hotel's offer page (https://www.terrassenhof.de/angebotearrangements/eisbaden).
//
// To add a date, append it to `weekends` (ISO dates, start = Friday) or `dayWorkshops`
// (start = end). The templates only see dates whose last day is not before the *build* date, so a
// past workshop disappears with the next deploy — not on its own.

const weekends = [
    { start: '2026-10-30', end: '2026-11-01' },
    { start: '2026-12-18', end: '2026-12-20' },
];
const dayWorkshops = [
    { start: '2026-12-19', end: '2026-12-19' },
    { start: '2027-01-30', end: '2027-01-30' },
];

const today = new Date().toISOString().slice(0, 10);

// Drops past dates and sorts the rest chronologically.
const upcoming = (list) =>
    list.filter((t) => t.end >= today).sort((a, b) => a.start.localeCompare(b.start));

module.exports = { weekends: upcoming(weekends), dayWorkshops: upcoming(dayWorkshops) };
