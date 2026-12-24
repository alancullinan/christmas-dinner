# Christmas Dinner

A kitchen dashboard that counts down to each job for Christmas dinner. Set the serving time and it works back from there.

It is a static PWA with no build step or dependencies. Serve the folder over HTTPS (or localhost) and open it. The plan is stored only on the device you use.

- `schedule.js`: default dishes and all timing logic
- `app.js`: screens, alerts, screen wake lock
- `sw.js`: offline support. On release, bump the number in `CACHE_NAME` and every `?v=` in `index.html`

Tests: `node --test tests/schedule.test.js`, and `node tests/browser.js` (needs Playwright).
