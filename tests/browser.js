// Runs against a temp copy under a subpath, as on GitHub Pages.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
(async () => {
  const src = path.join(__dirname, '..'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'xmas-')), shots = process.env.SHOTS;
  for (const f of ['index.html', 'app.js', 'schedule.js', 'styles.css', 'sw.js', 'manifest.webmanifest', 'chef2.webp', 'icons']) fs.cpSync(path.join(src, f), path.join(dir, f), { recursive: true });
  const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', webp: 'image/webp', webmanifest: 'application/manifest+json' };
  const server = http.createServer((q, r) => {
    let p = new URL(q.url, 'http://x').pathname.replace(/^\/app\//, '') || 'index.html';
    const f = path.join(dir, p);
    if (!q.url.startsWith('/app/') || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': types[p.split('.').pop()], 'cache-control': 'max-age=600' }); r.end(fs.readFileSync(f));
  }).listen(0);
  const url = `http://localhost:${server.address().port}/app/`;
  const browser = await chromium.launch(), errors = [];
  const open = async (opts, time) => {
    const ctx = await browser.newContext(Object.assign({ timezoneId: 'Europe/Dublin' }, opts));
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('dialog', (d) => d.accept());
    if (time) await page.clock.install({ time: new Date(time) });
    await page.goto(url);
    return { ctx, page };
  };
  const shot = (page, n) => shots && page.screenshot({ path: path.join(shots, n + '.png') });

  // A cooking session, with a controlled clock.
  let { ctx, page } = await open({ viewport: { width: 1180, height: 820 } }, '2026-12-25T09:09:00Z');
  await page.click('[data-view=plan]');
  await page.click('[data-act=done][data-id=t-fridge]');
  await page.click('[data-act=done][data-id=t-heat]');
  await page.click('[data-view=now]');
  assert.match(await page.textContent('.hero h1'), /Ham on the hob/);
  await page.clock.runFor(61000);
  assert.ok(await page.$('.hero.due'), 'turns red when due');
  await shot(page, 'due');
  await page.click('.hero [data-act=done]');
  assert.match(await page.textContent('.hero h1'), /Turkey in/);
  await page.click('.hero [data-act=done]');
  await page.click('.hero [data-act=snooze]');
  await page.clock.runFor(1000);
  await shot(page, 'now');
  assert.equal(await page.locator('.cook').count(), 2);
  assert.ok(await page.locator('.spark').count(), 'finishing a job celebrates');
  await page.clock.runFor(1500);
  assert.equal(await page.locator('.spark').count(), 0, 'and tidies up');
  assert.match(await page.textContent('.banner strong'), /Alan’s Christmas Dinner Plan/);
  await page.reload();
  assert.equal(await page.locator('.cook').count(), 2, 'progress survives a reload');
  await page.click('[data-view=setup]');
  await page.fill('[data-set=serve]', '2026-12-25T16:00'); await page.press('[data-set=serve]', 'Tab');
  assert.match(await page.textContent('#serveLabel'), /16:00/);
  await page.click('summary:has-text("Turkey")');
  await page.fill('[data-set=kg]', '6'); await page.press('[data-set=kg]', 'Tab');
  assert.equal(await page.inputValue('[data-set=cook][data-id=turkey]'), '260');
  await page.fill('#newName', '<b>Cabbage</b>'); await page.fill('#newMins', '40'); await page.click('[data-act=add]');
  assert.equal(await page.locator('summary b').count(), 0, 'names are escaped');
  await shot(page, 'setup');
  while (await page.locator('.hero [data-act=done]').count() === 0) await page.click('[data-view=now]');
  await page.evaluate(() => { const k = 'christmas-dinner', s = JSON.parse(localStorage.getItem(k)); for (const d of s.dishes) for (const x of d.steps) s.done[x.id] = Date.now(); localStorage.setItem(k, JSON.stringify(s)); });
  await page.reload();
  assert.match(await page.textContent('.hero'), /All done.*\d+ jobs/s);
  await shot(page, 'finished');
  await page.setViewportSize({ width: 820, height: 1180 });
  await shot(page, 'finished-portrait');
  await ctx.close();

  // Layout: hero buttons reachable, nothing spills sideways.
  for (const [w, h] of [[375, 667], [393, 852], [852, 393], [744, 1133], [820, 1180], [1024, 1366], [1366, 1024], [1920, 1080]]) {
    const s = await open({ viewport: { width: w, height: h } }, '2026-12-25T12:20:00Z');
    for (const v of ['now', 'plan', 'setup']) {
      await s.page.click(`[data-view=${v}]`);
      assert.ok(await s.page.evaluate(() => { const m = document.getElementById('main'); return m.scrollWidth <= m.clientWidth && document.documentElement.scrollWidth <= innerWidth; }), `${v} overflows at ${w}x${h}`);
    }
    await s.page.click('[data-view=now]');
    if (w > 640) assert.ok((await s.page.locator('header').boundingBox()).height < 80, `header wraps at ${w}x${h}`);
    await shot(s.page, `now-${w}`);
    const b = await s.page.locator('.hero [data-act=done]').boundingBox();
    if (h > 700) {
      const c = await s.page.locator('.chef img').boundingBox(), t = await s.page.evaluate(() => { const r = document.createRange(); r.selectNodeContents(document.querySelector('.hero h1')); const x = r.getBoundingClientRect(); return { y: x.y, right: x.right }; });
      assert.ok(c.width > 50 && (c.y + c.height <= t.y + 8 || t.right <= c.x), `chef covers the heading at ${w}x${h}`);
    }
    if (h > 600) assert.ok(b.y + b.height <= h, `Done button below the fold at ${w}x${h}`);
    await s.ctx.close();
  }

  // The last half hour is all pleas for help, on one line on an iPad.
  const f = await open({ viewport: { width: 820, height: 1180 } }, '2026-12-25T13:35:00Z');
  for (let i = 0; i < 4; i++) {
    assert.match(await f.page.textContent('#tagline'), /Bríd, Cara/);
    assert.ok((await f.page.locator('#tagline').boundingBox()).height < 30, 'tagline wraps');
    await f.page.clock.runFor(30000);
  }
  await f.ctx.close();

  // Offline launch, then a new release landing over an old install.
  ({ ctx, page } = await open({}));
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await ctx.setOffline(true); await page.reload();
  assert.ok(await page.$('.hero'), 'works offline');
  await page.waitForFunction(() => document.querySelector('.chef img').naturalWidth > 0);
  await ctx.setOffline(false);
  const edit = (f, fn) => fs.writeFileSync(path.join(dir, f), fn(fs.readFileSync(path.join(dir, f), 'utf8')));
  edit('index.html', (t) => t.replace(/\?v=\d+"/g, '?v=next"')); // worker deliberately unchanged
  edit('app.js', (t) => t + '\nwindow.RELEASE = 2;');
  await page.reload();
  assert.equal(await page.evaluate(() => window.RELEASE), 2, 'new release lands');
  assert.deepEqual(errors, []);
  await browser.close(); server.close(); fs.rmSync(dir, { recursive: true });
  console.log('browser checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
