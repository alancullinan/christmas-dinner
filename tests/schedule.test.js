const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const S = require('../schedule.js');
const M = S.MIN, serve = new Date(2026, 11, 25, 15, 0).getTime();
const fresh = () => Object.assign(S.defaultState(serve - 864e5), { serveAt: serve });
const at = (s, id) => S.plan(s).find((i) => i.id === id);

test('defaults to 2pm on Christmas Day', () => assert.equal(S.defaultServeAt(new Date(2026, 11, 24, 13).getTime()), new Date(2026, 11, 25, 14, 0).getTime()));
test('ham follows the packet', () => {
  const s = fresh();
  assert.equal(at(s, 'h-off').due - at(s, 'h-simmer').due, 190 * M);
  assert.equal(at(s, 'h-out').due - at(s, 'h-glaze').due, 15 * M);
  assert.ok(at(s, 'h-carve').due - at(s, 'h-out').due >= 10 * M);
});
test('turkey joint: 3 hours, with a check at 2h20', () => {
  const s = fresh();
  assert.equal(at(s, 't-out').due - at(s, 't-in').due, 180 * M);
  assert.equal(at(s, 't-foil').due - at(s, 't-in').due, 140 * M);
});
test('turkey is out before the oven goes up', () => { const s = fresh(); assert.ok(at(s, 't-out').due <= at(s, 'r-fat').due); });
test('moving dinner does not lengthen cooking already under way', () => {
  const s = fresh(), out = at(s, 't-out').due;
  s.done['t-in'] = at(s, 't-in').due;
  s.serveAt += 30 * M;
  assert.equal(at(s, 't-out').due, out);
  assert.equal(at(s, 't-carve').due, serve + 10 * M);
});
test('a late start pushes the linked steps', () => {
  const s = fresh(), out = at(s, 't-out').due;
  s.done['t-in'] = at(s, 't-in').due + 25 * M;
  assert.equal(at(s, 't-out').due, out + 25 * M);
});
test('lateness clears once dinner moves by the suggested amount', () => {
  const s = fresh();
  for (const i of S.plan(s)) if (i.due < at(s, 't-in').due) s.done[i.id] = i.due;
  const now = at(s, 't-in').due + 70 * M;
  for (const i of S.plan(s)) if (i.due <= now) s.done[i.id] = now;
  const late = S.lateness(s, S.plan(s), now);
  assert.ok(late);
  s.serveAt += late.minutes * M;
  assert.equal(S.lateness(s, S.plan(s), now), null);
});
test('an unticked late turkey is reported before it is ticked', () => {
  const s = fresh(), now = at(s, 't-in').due + 90 * M;
  for (const i of S.plan(s)) if (i.due <= now && i.id !== 't-in') s.done[i.id] = i.due;
  const late = S.lateness(s, S.plan(s), now);
  assert.equal(late.dish, 'Turkey');
  assert.equal(late.minutes, 50); // 90 late, less the 40 spare in a 70 minute rest
});
test('no lateness on schedule', () => { const s = fresh(); assert.equal(S.lateness(s, S.plan(s), serve - 864e5), null); });
test('snoozing the last step is reported and resolved by moving dinner', () => {
  const s = fresh();
  s.snooze['r-out'] = serve + 10 * M;
  assert.equal(S.lateness(s, S.plan(s), serve - 864e5).minutes, 10);
  s.serveAt += 10 * M;
  assert.equal(S.lateness(s, S.plan(s), serve - 864e5), null);
});
test('clock edits pick the nearest day', () => assert.equal(S.clockNear('23:50', new Date(2026, 11, 25, 0, 10).getTime()), new Date(2026, 11, 24, 23, 50).getTime()));
test('a saved plan gains the new dishes and keeps your changes', () => {
  const s = fresh();
  delete s.rev;
  s.dishes = s.dishes.filter((d) => !['plainstuffing', 'croquettes'].includes(d.id));
  s.dishes.splice(-1, 0, { id: 'pigs', name: 'Pigs', on: true, steps: [] }, { id: 'mine', name: 'Mine', on: true, custom: true, steps: [] });
  s.dishes.find((d) => d.id === 'mash').on = false;
  s.done['t-fridge'] = 5;
  S.upgrade(s);
  const ids = s.dishes.map((d) => d.id);
  assert.ok(ids.includes('plainstuffing') && ids.includes('croquettes') && ids.includes('mine') && !ids.includes('pigs'));
  assert.equal(ids.at(-1), 'serve');
  assert.equal(s.dishes.find((d) => d.id === 'mash').on, false);
  assert.equal(s.done['t-fridge'], 5);
  assert.equal(at(s, 's-in').label, 'Sausage meat stuffing balls in');
});
test('a saved plan gains the second glaze coat, once, keeping edited times', () => {
  const s = fresh(), ham = s.dishes.find((d) => d.id === 'ham');
  s.rev = 6;
  ham.steps = ham.steps.filter((x) => x.id !== 'h-coat');
  ham.steps.find((x) => x.id === 'h-out').before = 40;
  s.dishes.find((d) => d.id === 'stuffing').steps[0].before = 45;
  S.upgrade(S.upgrade(s));
  assert.deepEqual(ham.steps.slice(-4).map((x) => [x.id, x.before]), [['h-glaze', 60], ['h-coat', 50], ['h-out', 40], ['h-carve', 15]]);
  assert.equal(s.dishes.find((d) => d.id === 'stuffing').steps[0].before, 45);
});
test('a saved plan gets softer veg and keeps the mash', () => {
  const s = fresh();
  s.rev = 7;
  s.dishes.find((d) => d.id === 'roots').steps.splice(1, 2);
  s.dishes.find((d) => d.id === 'sprouts').steps[0].before = 14;
  S.upgrade(s);
  assert.equal(at(s, 'v-drain').due - at(s, 'v-boil').due, 10 * M);
  assert.equal(at(s, 'b-off').due - at(s, 'b-on').due, 15 * M);
  assert.ok(at(s, 'm-mash'));
});
test('a saved plan gets the new croquette times and leaves edited veg alone', () => {
  const s = fresh();
  s.rev = 8;
  s.dishes.find((d) => d.id === 'croquettes').steps[0].before = 22;
  s.dishes.find((d) => d.id === 'sprouts').steps[0].before = 25;
  S.upgrade(s);
  assert.equal(at(s, 'q-out').due - at(s, 'q-in').due, 20 * M);
  assert.equal(s.dishes.find((d) => d.id === 'sprouts').steps[0].before, 25);
});
test('step ids are unique', () => { const ids = S.plan(fresh()).map((i) => i.id); assert.equal(new Set(ids).size, ids.length); });
test('cache version matches index.html', () => {
  const r = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const v = r('sw.js').match(/christmas-dinner-(\d+)'/)[1], found = [...r('index.html').matchAll(/\?v=(\d+)/g)].map((m) => m[1]);
  assert.deepEqual(found, [v, v, v]);
});
