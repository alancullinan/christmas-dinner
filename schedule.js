/* Pure scheduling logic: no DOM, no storage. Works in the browser and in Node.
 *
 * Every step has `before`: minutes before serving when it is planned.
 * A `linked` step is tied to the step above it (turkey out follows turkey in),
 * so once that one is ticked, it follows the real time rather than the plan.
 * Moving dinner therefore never lengthens the cooking of something already in.
 */
(function (root) {
  const MIN = 60000;
  let seq = 0;
  const uid = () => 'c' + Date.now().toString(36) + (seq++).toString(36);

  // Boneless breast joint: 40 min per kg plus 20, rounded to 5. The cautious end of published guidance.
  const turkeyMinutes = (kg) => Math.round((kg * 40 + 20) / 5) * 5;

  function turkeySteps(cook) {
    const out = 90;
    const into = out + cook;
    return [
      { id: 't-fridge', label: 'Take turkey out of the fridge', before: into + 60, note: 'Leave the netting on. Pat dry, butter and season.' },
      { id: 't-heat', label: 'Preheat oven for turkey', before: into + 20, note: '180°C, or 160°C fan.' },
      { id: 't-in', label: 'Turkey in the oven', before: into, note: 'Cover loosely with foil.' },
      { id: 't-foil', label: 'Check turkey temperature, foil off, baste', before: out + Math.min(40, Math.round(cook / 3)), linked: true, note: 'Probe the centre of the joint. If it is already 75°C, take it out now and tick the next step too.' },
      { id: 't-out', label: 'Check turkey and take it out', before: out, linked: true, note: '75°C in the centre of the thickest part. If not, press +5 and check again. Rest it under foil.' },
      { id: 't-carve', label: 'Carve the turkey', before: 20, minGap: 30, note: 'Netting off first. Save the resting juices for the gravy.' }
    ];
  }

  function hamSteps(simmer) {
    const off = 70;
    return [
      { id: 'h-on', label: 'Ham on the hob', before: off + simmer + 30, note: 'Packaging off, netting on. Cover with cold water and bring to the boil.' },
      { id: 'h-simmer', label: 'Ham boiling: turn down to a simmer', before: off + simmer, linked: true, note: 'Tick this when it actually reaches the boil. The simmer is timed from here.' },
      { id: 'h-off', label: 'Drain the ham', before: off, linked: true, note: 'Remove netting and rind, score the fat, pat it dry. Brush on half the honey and mustard glaze.' },
      { id: 'h-glaze', label: 'Ham in the oven to glaze', before: 60, minGap: 5, note: '200°C fan, in a foil-lined tin. Goes in while still hot from the pot.' },
      { id: 'h-coat', label: 'Second coat of glaze on the ham', before: 52, linked: true, note: 'Brush on the rest. Watch it from here: it is over half sugar and burns quickly.' },
      { id: 'h-out', label: 'Ham out: cover with foil', before: 45, linked: true, note: 'Glaze should be golden and sticky, and the ham piping hot throughout. Rest at least 10 minutes. Do not reheat.' },
      { id: 'h-carve', label: 'Carve the ham', before: 15, minGap: 10, note: '' }
    ];
  }

  const dish = (id, name, on, steps, extra) => Object.assign({ id, name, on, steps }, extra);

  function defaultDishes() {
    const cook = turkeyMinutes(4.022);
    return [
      dish('turkey', 'Turkey', true, turkeySteps(cook), { kg: 4.022, cook }),
      dish('ham', 'Ham', true, hamSteps(190), { cook: 190 }),
      dish('roasties', 'Roast potatoes', true, [
        { id: 'r-peel', label: 'Peel and cut roast potatoes', before: 135, note: 'Sit them in cold water.' },
        { id: 'r-boil', label: 'Parboil roast potatoes', before: 105, note: 'Salted water, about 10 minutes once boiling.' },
        { id: 'r-fat', label: 'Oven up to 200°C fan, fat in to heat', before: 87, note: '220°C without a fan. Drain the potatoes and rough up the edges.' },
        { id: 'r-in', label: 'Roast potatoes in', before: 70, note: 'Into the hot fat, one layer.' },
        { id: 'r-turn', label: 'Turn the roast potatoes', before: 38, linked: true, note: '' },
        { id: 'r-out', label: 'Roast potatoes out', before: 5, linked: true, note: 'Golden and crisp. Salt them now.' }
      ]),
      dish('roots', 'Carrots and parsnips', true, [
        { id: 'v-prep', label: 'Prep carrots, parsnips and sprouts', before: 165, note: '' },
        { id: 'v-boil', label: 'Parboil carrots and parsnips', before: 65, note: 'Boiling salted water from the kettle. Carrots first, parsnips in for the last 4 minutes.' },
        { id: 'v-drain', label: 'Drain carrots and parsnips', before: 55, linked: true, note: 'A knife should slide in easily. Let them steam dry.' },
        { id: 'v-in', label: 'Carrots and parsnips in', before: 45, note: 'Oil, salt, a little honey. Takes the ham’s place.' },
        { id: 'v-out', label: 'Carrots and parsnips out', before: 5, linked: true, note: 'Soft all the way through and golden at the edges.' }
      ]),
      dish('stuffing', 'Sausage meat stuffing balls', true, [
        { id: 's-in', label: 'Sausage meat stuffing balls in', before: 42, note: 'Golf ball size, spaced out on a tray. Wash your hands after handling them raw.' },
        { id: 's-out', label: 'Check stuffing balls and take them out', before: 10, linked: true, note: '75°C in the middle of the biggest one. If not, press +5 and check again.' }
      ]),
      dish('plainstuffing', 'Plain stuffing', true, [
        { id: 'l-in', label: 'Plain stuffing in', before: 17, note: 'In its own dish, loosely covered with foil.' },
        { id: 'l-out', label: 'Plain stuffing out', before: 7, linked: true, note: 'Piping hot in the middle.' }
      ]),
      dish('croquettes', 'Potato croquettes (air fryer)', true, [
        { id: 'q-in', label: 'Croquettes in the air fryer', before: 27, note: '180°C. Out of the foil tray and into the basket, in one layer with gaps.' },
        { id: 'q-shake', label: 'Turn the croquettes', before: 17, linked: true, note: 'Gently, with tongs. They are soft and can split if shaken.' },
        { id: 'q-out', label: 'Check croquettes and take them out', before: 7, linked: true, note: 'Golden and 75°C in the middle. If not, press +5 and check again. Do not reheat.' }
      ]),
      dish('mash', 'Mashed potato', true, [
        { id: 'm-on', label: 'Mash potatoes on to boil', before: 50, note: '' },
        { id: 'm-mash', label: 'Drain and mash', before: 25, linked: true, note: 'Butter, warm milk. Lid on to keep warm.' }
      ]),
      dish('sprouts', 'Brussels sprouts', true, [
        { id: 'b-on', label: 'Sprouts on', before: 21, note: 'Into boiling salted water. Halve any big ones.' },
        { id: 'b-off', label: 'Drain the sprouts', before: 6, linked: true, note: 'Soft when you push a knife in. Butter and pepper.' }
      ]),
      dish('gravy', 'Gravy', true, [
        { id: 'g-on', label: 'Start the gravy', before: 30, note: 'Use the turkey tin.' },
        { id: 'g-hot', label: 'Gravy bubbling hot, into the jug', before: 4, note: '' }
      ]),
      dish('table', 'Table and plates', true, [
        { id: 'a-table', label: 'Set the table, cranberry sauce out', before: 120, note: '' },
        { id: 'a-plates', label: 'Warm the plates', before: 12, note: '' }
      ]),
      dish('pudding', 'Christmas pudding', false, [
        { id: 'c-on', label: 'Pudding on to steam', before: 60, note: 'Go by the packet time. Check the water level.' },
        { id: 'c-off', label: 'Pudding ready', before: -60, linked: true, note: '' }
      ]),
      dish('serve', 'Dinner', true, [
        { id: 'serve', label: 'Dinner is served', before: 0, note: 'Happy Christmas!' }
      ], { fixed: true })
    ];
  }

  function defaultServeAt(now) {
    const d = new Date(now);
    let s = new Date(d.getFullYear(), 11, 25, 14, 0).getTime();
    if (s <= now) s = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 14, 0).getTime();
    return s;
  }

  const defaultState = (now) => ({ v: 1, rev: REV, serveAt: defaultServeAt(now), dishes: defaultDishes(), done: {}, snooze: {}, sound: true });

  /** Bring a saved plan up to date without touching ticks, serving time or other dishes. */
  const REV = 9;
  function upgrade(state) {
    const from = state.rev || 0;
    if (from < 6) addStuffings(state);
    if (from < 7) addGlaze(state);
    if (from < 8) resetSteps(state, ['roots', 'sprouts']); // softer veg
    if (from < 9) resetSteps(state, ['croquettes']); // packet times
    state.rev = Math.max(from, REV);
    return state;
  }
  function resetSteps(state, ids) {
    for (const d of defaultDishes()) {
      const mine = state.dishes.find((x) => x.id === d.id);
      if (mine && ids.includes(d.id)) mine.steps = d.steps;
    }
  }
  function addGlaze(state) {
    const ham = state.dishes.find((d) => d.id === 'ham');
    if (!ham) return;
    const latest = hamSteps(ham.cook);
    for (const s of ham.steps) s.note = (latest.find((x) => x.id === s.id) || s).note;
    const i = ham.steps.findIndex((s) => s.id === 'h-glaze'), glaze = ham.steps[i], out = ham.steps[i + 1];
    if (!glaze || !out || out.id !== 'h-out') return;
    ham.steps.splice(i + 1, 0, Object.assign(latest.find((x) => x.id === 'h-coat'), { before: Math.floor((glaze.before + out.before) / 2) }));
  }
  function addStuffings(state) {
    const latest = defaultDishes();
    state.dishes = state.dishes.filter((d) => d.id !== 'pigs');
    const old = state.dishes.find((d) => d.id === 'stuffing');
    if (old) Object.assign(old, latest.find((d) => d.id === 'stuffing'), { on: old.on });
    for (const d of latest) if (!state.dishes.some((x) => x.id === d.id)) state.dishes.splice(-1, 0, d);
  }

  /** Work out when every step is due. Returns a time-sorted list. */
  function plan(state) {
    const all = [];
    for (const d of state.dishes) {
      if (!d.on) continue;
      let prev = null;
      for (const s of d.steps) {
        const planned = state.serveAt - s.before * MIN;
        let due = planned;
        if (s.linked && prev) due = (prev.doneAt || prev.due) + (prev.before - s.before) * MIN;
        if (state.snooze[s.id]) due = Math.max(due, state.snooze[s.id]);
        const item = Object.assign({}, s, { dishId: d.id, dish: d.name, planned, due, doneAt: state.done[s.id] || null, prev });
        all.push(item);
        prev = item;
      }
    }
    return all.sort((a, b) => (a.doneAt || a.due) - (b.doneAt || b.due) || b.before - a.before);
  }

  /** Things cooking now: a ticked step whose linked follow-up is not ticked. */
  const cooking = (items) => items.filter((i) => i.linked && i.prev && i.prev.doneAt && !i.doneAt);

  /** The dish pushing dinner back the most, or null. Minutes are rounded up to 5. */
  function lateness(state, items, now) {
    let worst = null;
    const consider = (item, ms) => {
      if (ms >= 3 * MIN && (!worst || ms > worst.ms)) worst = { ms, dish: item.dish, minutes: Math.ceil(ms / (5 * MIN)) * 5 };
    };
    // Best case from here: anything unticked and overdue happens now, and what is linked to it follows.
    const ends = (i) => i.doneAt || Math.max(i.due, now, i.linked && i.prev ? ends(i.prev) + (i.prev.before - i.before) * MIN : 0);
    for (const i of items) {
      if (i.doneAt || i.dishId === 'serve') continue;
      if (i.minGap && i.prev) consider(i, ends(i.prev) + i.minGap * MIN - Math.max(i.planned, i.due));
      if (i.before >= 0) consider(i, (i.linked ? ends(i) : i.due) - state.serveAt);
    }
    return worst;
  }

  /** Nearest timestamp to `near` with the clock time "HH:MM". */
  function clockNear(hhmm, near) {
    const [h, m] = hhmm.split(':').map(Number);
    const d = new Date(near);
    return [-1, 0, 1].map((o) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + o, h, m).getTime())
      .reduce((a, b) => (Math.abs(b - near) < Math.abs(a - near) ? b : a));
  }

  function duration(ms) {
    const t = Math.floor(Math.abs(ms) / 1000);
    const p = (n) => String(n).padStart(2, '0');
    const h = Math.floor(t / 3600);
    return h ? h + ':' + p(Math.floor(t / 60) % 60) + ':' + p(t % 60) : p(Math.floor(t / 60)) + ':' + p(t % 60);
  }

  const api = { MIN, uid, turkeyMinutes, turkeySteps, hamSteps, defaultState, defaultServeAt, upgrade, plan, cooking, lateness, clockNear, duration };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Schedule = api;
})(typeof self !== 'undefined' ? self : this);
