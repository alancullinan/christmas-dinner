(function () {
  const S = window.Schedule;
  const KEY = 'christmas-dinner';
  const $ = (id) => document.getElementById(id);
  const main = $('main');
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
  const hm = (t) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const day = (t) => (new Date(t).toDateString() === new Date().toDateString() ? '' : new Date(t).toLocaleDateString('en-GB', { weekday: 'short' }) + ' ');

  const PICS = { turkey: '🦃', ham: '🍖', roasties: '🥔', roots: '🥕', stuffing: '🧆', plainstuffing: '🌿', croquettes: '🥔', mash: '🥣', sprouts: '🥬', gravy: '🫙', table: '🍽️', pudding: '🍮', serve: '🎄' };
  const pic = (id) => `<span aria-hidden="true">${PICS[id] || '⭐'}</span>`;

  let state = load();
  let view = 'now';
  let signature = '';
  let openDish = '';

  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      if (s && s.v === 1) return S.upgrade(s);
    } catch (e) { /* fall through to a fresh plan */ }
    return S.defaultState(Date.now());
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch (e) { toast('Could not save. Changes will be lost if this page closes.'); }
  }
  function commit() { save(); render(); }

  let toastTimer;
  function toast(text, undo) {
    $('toast').textContent = text;
    if (undo) {
      const b = document.createElement('button');
      b.textContent = 'Undo';
      b.onclick = () => { $('toast').className = ''; undo(); };
      $('toast').append(b);
    }
    $('toast').className = 'on';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { $('toast').className = ''; }, 8000);
  }

  /* ---------- keep the screen on ---------- */
  let lock = null, lockPending = false;
  async function keepAwake() {
    if (!navigator.wakeLock || lock || lockPending || document.hidden) return;
    lockPending = true;
    try {
      lock = await navigator.wakeLock.request('screen');
      lock.addEventListener('release', () => { lock = null; });
    } catch (e) { lock = null; }
    lockPending = false;
  }
  document.addEventListener('visibilitychange', () => { keepAwake(); tick(); });

  /* ---------- sound ---------- */
  let audio = null;
  function unlock() {
    keepAwake();
    if (!audio) {
      const A = window.AudioContext || window.webkitAudioContext;
      if (!A) return;
      // Lets the chime through an iPhone's silent switch, where supported.
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* optional */ }
      audio = new A();
    }
    if (audio.state !== 'running') audio.resume().catch(() => {});
  }
  document.addEventListener('pointerup', unlock);
  document.addEventListener('keydown', unlock);
  // Tunes are [frequency, beats] pairs. All traditional and out of copyright.
  const JINGLE = [[659, 1], [659, 1], [659, 2], [659, 1], [659, 1], [659, 2], [659, 1], [784, 1], [523, 1.5], [587, 0.5], [659, 4]];
  const WISH = [[392, 1], [523, 1], [523, 0.5], [587, 0.5], [523, 0.5], [494, 0.5], [440, 1], [440, 1], [440, 1], [587, 1], [587, 0.5], [659, 0.5], [587, 0.5], [523, 0.5], [494, 1], [392, 1], [392, 1],
    [659, 1], [659, 0.5], [698, 0.5], [659, 0.5], [587, 0.5], [523, 1], [440, 1], [392, 0.5], [392, 0.5], [440, 1], [587, 1], [494, 1], [523, 2]];
  const SOON = [[784, 1], [659, 2]];
  function play(tune, beat) {
    if (!state.sound || !audio || audio.state !== 'running') return;
    let t = audio.currentTime + 0.05;
    for (const [f, beats] of tune) {
      // A bell: the note plus two quieter, higher partials.
      for (const [ratio, vol] of [[1, 0.4], [2.76, 0.1], [5.4, 0.04]]) {
        const o = audio.createOscillator(), g = audio.createGain();
        o.frequency.value = f * ratio;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
        o.connect(g).connect(audio.destination);
        o.start(t); o.stop(t + 1);
      }
      t += beats * beat;
    }
  }
  function celebrate(x, y, big) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    for (let i = 0; i < (big ? 70 : 18); i++) {
      const s = document.createElement('span');
      s.className = 'spark';
      s.setAttribute('aria-hidden', 'true');
      s.textContent = ['❄️', '⭐', '🎄', '🎁', '🔔'][i % 5];
      s.style.left = (big ? Math.random() * innerWidth : x) + 'px';
      s.style.top = (big ? -40 : y) + 'px';
      document.body.append(s);
      const dx = (Math.random() - 0.5) * (big ? 160 : 420), dy = big ? innerHeight + 80 : -80 - Math.random() * 260, ms = big ? 3000 + Math.random() * 4000 : 1300;
      s.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${dx}px, ${dy}px) rotate(${dx}deg)`, opacity: big ? 1 : 0 }], { duration: ms, easing: big ? 'linear' : 'ease-out', fill: 'forwards' });
      setTimeout(() => s.remove(), ms);
    }
  }
  let lastTick = Date.now(), lastChime = 0;
  function alerts(todo, now) {
    const due = todo.filter((i) => i.due <= now);
    const fresh = due.some((i) => i.due > lastTick);
    // Repeat every minute for the first ten minutes something is overdue.
    const nag = due.some((i) => now - i.due < 10 * S.MIN) && now - lastChime > 60000;
    if (fresh || nag) { lastChime = now; play(JINGLE, 0.24); }
    else if (todo.some((i) => i.due - 5 * S.MIN > lastTick && i.due - 5 * S.MIN <= now)) play(SOON, 0.3);
    lastTick = now;
  }

  /* ---------- actions ---------- */
  function markDone(id) {
    const item = S.plan(state).find((i) => i.id === id);
    state.done[id] = Date.now();
    commit();
    toast('Done: ' + item.label, () => { delete state.done[id]; commit(); });
  }
  function snooze(id) {
    const item = S.plan(state).find((i) => i.id === id);
    state.snooze[id] = Math.max(item.due, Date.now()) + 5 * S.MIN;
    commit();
  }
  const findStep = (id) => { for (const d of state.dishes) for (const s of d.steps) if (s.id === id) return s; };
  const findDish = (id) => state.dishes.find((d) => d.id === id);

  main.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const id = b.dataset.id;
    const act = b.dataset.act;
    if (act === 'done') {
      celebrate(e.clientX, e.clientY, id === 'serve');
      if (id === 'serve') play(WISH, 0.36);
      markDone(id);
    }
    if (act === 'undo') { delete state.done[id]; commit(); }
    if (act === 'snooze') snooze(id);
    if (act === 'delay') {
      const was = state.serveAt;
      state.serveAt += b.dataset.min * S.MIN;
      commit();
      toast('Dinner is now at ' + hm(state.serveAt), () => { state.serveAt = was; commit(); });
    }
    if (act === 'remove') { state.dishes = state.dishes.filter((d) => d.id !== id); commit(); }
    if (act === 'add') {
      const name = $('newName').value.trim(), mins = Math.round(+$('newMins').value);
      if (!name || !(mins > 0)) return toast('Enter a name and how many minutes it takes.');
      const d = S.uid();
      state.dishes.splice(-1, 0, { id: d, name, on: true, custom: true, steps: [
        { id: d + 'a', label: name + ' on', before: mins + 5, note: '' },
        { id: d + 'b', label: name + ' ready', before: 5, linked: true, note: '' }] });
      openDish = d;
      commit();
    }
    if (act === 'clear' && confirm('Clear every tick and delay? Your dishes and times stay.')) { state.done = {}; state.snooze = {}; commit(); }
    if (act === 'reset' && confirm('Go back to the original dishes and times? This removes all your changes.')) { state = S.defaultState(Date.now()); commit(); }
  });

  main.addEventListener('change', (e) => {
    const el = e.target, k = el.dataset.set, id = el.dataset.id;
    if (!k) return;
    if (k === 'serve') { const t = new Date(el.value).getTime(); if (t) state.serveAt = t; }
    if (k === 'on') findDish(id).on = el.checked;
    if (k === 'label') findStep(id).label = el.value.trim() || findStep(id).label;
    if (k === 'time' && el.value) {
      const s = findStep(id);
      s.before = Math.round((state.serveAt - S.clockNear(el.value, state.serveAt - s.before * S.MIN)) / S.MIN);
      delete state.snooze[id];
      findDish(el.dataset.dish).steps.sort((a, b) => b.before - a.before);
    }
    if (k === 'doneAt' && el.value) state.done[id] = S.clockNear(el.value, state.done[id]);
    if ((k === 'kg' || k === 'cook') && +el.value > 0) {
      const d = findDish(id);
      d[k] = +el.value;
      if (k === 'kg') d.cook = S.turkeyMinutes(d.kg);
      d.steps = id === 'turkey' ? S.turkeySteps(d.cook) : S.hamSteps(d.cook);
    }
    commit();
  });
  main.addEventListener('toggle', (e) => {
    if (e.target.dataset.dish && e.target.open) openDish = e.target.dataset.dish;
    else if (openDish === e.target.dataset.dish) openDish = '';
  }, true);

  document.querySelectorAll('[data-view]').forEach((b) => { b.onclick = () => { view = b.dataset.view; main.scrollTop = 0; render(); }; });
  $('sound').onclick = () => {
    state.sound = !state.sound;
    commit();
    unlock();
    if (state.sound) setTimeout(() => play(JINGLE, 0.24), 150);
  };
  const rootEl = document.documentElement;
  $('full').hidden = !rootEl.requestFullscreen;
  $('full').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : rootEl.requestFullscreen().catch(() => toast('Full screen was blocked by the browser.')));
  document.addEventListener('fullscreenchange', () => { $('full').textContent = document.fullscreenElement ? 'Exit full screen' : 'Full screen'; });

  /* ---------- views ---------- */
  function chefSays(hero, now) {
    const left = hero.due - now;
    if (hero.dishId === 'serve') return 'Grub’s up!';
    if (left <= -5 * S.MIN) return 'I can explain.';
    if (left <= 0) return 'Go, go, go!';
    if (left <= 5 * S.MIN) return 'Nearly time…';
    if (left > 3 * 60 * S.MIN) return 'Early night, chef.';
    return left > 20 * S.MIN ? 'Time for a mince pie.' : 'All under control.';
  }
  function nowView(items, todo, now) {
    const hero = todo[0];
    if (!hero) return `<div class="now"><div class="hero"><img class="bigchef" src="chef2.webp" alt="Alan the Christmas chef"><div class="pic">🎄🎅🎁</div><h1>All done. Happy Christmas!</h1><div class="note">${items.length} jobs, one app and no takeaway. Alan will now be accepting apologies from anyone who laughed. Bríd, Cara and Emma are on the washing up.</div></div></div>`;
    const due = hero.due <= now;
    const late = S.lateness(state, items, now);
    const cook = S.cooking(items);
    const next = todo.slice(1, 8);
    return `<div class="now"><div class="hero ${due ? 'due' : ''}">
      <div class="when">${due ? 'Do this now. It was due at ' : 'Next job, at '}${day(hero.due)}${hm(hero.due)}</div>
      <div class="chef"><span>${chefSays(hero, now)}</span><img src="chef2.webp" alt="Alan the Christmas chef"></div><div class="pic ${hero.dishId === 'serve' ? '' : 'hat'}">${pic(hero.dishId)}</div>
      <h1>${esc(hero.label)}</h1>
      <div class="count" data-until="${hero.due}"></div>
      <div class="note">${esc(hero.note || '')}</div>
      <div class="actions"><button class="primary" data-act="done" data-id="${hero.id}">Done</button><button data-act="snooze" data-id="${hero.id}">+5 min</button></div>
    </div><div class="side">
      ${late ? `<div class="late"><span>${esc(late.dish)} is running about ${late.minutes} min behind.</span><button data-act="delay" data-min="${late.minutes}">Move dinner to ${hm(state.serveAt + late.minutes * S.MIN)}</button></div>` : ''}
      ${cook.length ? `<section><h2>On the go</h2>${cook.map((i) => `<div class="cook"><div><span>${pic(i.dishId)} ${esc(i.label)}</span><span class="num" data-until="${i.due}"></span></div><progress data-from="${i.prev.doneAt}" data-to="${i.due}" max="1"></progress></div>`).join('')}</section>` : ''}
      ${next.length ? `<section><h2>Coming up</h2>${next.map((i) => row(i, now)).join('')}</section>` : ''}
    </div></div>`;
  }
  const row = (i, now) => `<div class="row ${i.due <= now ? 'over' : ''}"><span class="t">${hm(i.due)}</span><span class="l">${pic(i.dishId)} ${esc(i.label)}</span><span class="c" data-until="${i.due}"></span><button data-act="done" data-id="${i.id}" aria-label="Done: ${esc(i.label)}">Done</button></div>`;

  function planView(items, now) {
    return `<div class="page">${items.map((i) => i.doneAt
      ? `<div class="row isdone"><input type="time" data-set="doneAt" data-id="${i.id}" value="${hm(i.doneAt)}" aria-label="Time done: ${esc(i.label)}"><span class="l">${esc(i.label)}</span><button data-act="undo" data-id="${i.id}">Undo</button></div>`
      : row(i, now).replace('</span><span class="c"', `<small>${esc(i.note || '')}</small></span><span class="c"`)).join('')}
      <p class="hint" style="margin-top:14px">Ticked something late? Correct the time beside it and whatever follows from it will adjust.</p></div>`;
  }

  function setupView() {
    const d = new Date(state.serveAt);
    const local = new Date(state.serveAt - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    return `<div class="page">
      <section><div class="field"><label for="serveIn">Dinner is served at</label><input id="serveIn" type="datetime-local" data-set="serve" value="${local}"></div>
      <p class="hint">Everything below is timed back from this. Keep the app open on screen, because alerts cannot sound while the device is locked.</p></section>
      <section><h2>Dishes</h2>${state.dishes.map(dishView).join('')}</section>
      <section><h2>Add a dish</h2><div class="field"><input id="newName" type="text" placeholder="Red cabbage" aria-label="Dish name"><input id="newMins" type="number" min="1" placeholder="Minutes" aria-label="Minutes to cook"><button data-act="add">Add dish</button></div></section>
      <section class="field"><button data-act="clear">Clear ticks</button><button data-act="reset">Start again from scratch</button></section>
      <p class="hint">Version 15. Screen stay-awake: ${!navigator.wakeLock ? 'not supported by this browser' : lock ? 'on' : 'off, tap anywhere to turn on'}.</p></div>`;
  }
  function dishView(d) {
    const extra = d.id === 'turkey'
      ? `<div class="field"><label>Weight (kg) <input type="number" step="any" min="0.5" data-set="kg" data-id="turkey" value="${d.kg}"></label><label>Cooking time (min) <input type="number" min="1" data-set="cook" data-id="turkey" value="${d.cook}"></label></div><p class="hint">Estimated for a boneless breast joint at 40 min per kg plus 20 min. A whole bird needs a different time, so enter that directly. If the joint is stuffed, include the stuffing in the weight. Changing these resets the turkey times below.</p>`
      : d.id === 'ham'
        ? `<div class="field"><label>Simmering time (min) <input type="number" min="1" data-set="cook" data-id="ham" value="${d.cook}"></label></div><p class="hint">3 hrs 10 mins, from the packet. Changing this resets the ham times below.</p>` : '';
    return `<div class="dishwrap">${d.fixed ? '' : `<input type="checkbox" data-set="on" data-id="${d.id}" ${d.on ? 'checked' : ''} aria-label="Include ${esc(d.name)}">`}
      <details data-dish="${d.id}" ${openDish === d.id ? 'open' : ''}><summary>${pic(d.id)} ${esc(d.name)}</summary>${extra}
      ${d.steps.map((s) => `<div class="edit"><input type="time" data-set="time" data-id="${s.id}" data-dish="${d.id}" value="${hm(state.serveAt - s.before * S.MIN)}" aria-label="Time: ${esc(s.label)}" ${d.fixed ? 'disabled' : ''}><input type="text" data-set="label" data-id="${s.id}" value="${esc(s.label)}" aria-label="Step name"></div>`).join('')}
      ${d.custom ? `<button class="custom-rm" data-act="remove" data-id="${d.id}">Remove dish</button>` : ''}</details></div>`;
  }

  /* ---------- drawing ---------- */
  const todoHero = (items) => items.find((i) => !i.doneAt);
  function sig(items, now) {
    if (view === 'setup') return 'setup';
    const late = S.lateness(state, items, now);
    return view + new Date(now).toDateString() + (late ? late.dish + late.minutes : '') + (todoHero(items) ? chefSays(todoHero(items), now) : '') + items.map((i) => i.id + i.due + (i.doneAt || '') + (i.due <= now)).join();
  }
  function render() {
    const now = Date.now(), items = S.plan(state), todo = items.filter((i) => !i.doneAt);
    signature = sig(items, now);
    main.innerHTML = view === 'now' ? nowView(items, todo, now) : view === 'plan' ? planView(items, now) : setupView();
    document.querySelectorAll('[data-view]').forEach((b) => b.setAttribute('aria-current', b.dataset.view === view));
    $('sound').textContent = state.sound ? 'Sound on' : 'Sound off';
    paint(now);
  }
  function paint(now) {
    main.querySelectorAll('[data-until]').forEach((el) => {
      const left = el.dataset.until - now;
      // Round up, so the countdown reaches 00:00 exactly when it is due.
      el.textContent = left > 0 ? S.duration(Math.ceil(left / 1000) * 1000) : '+' + S.duration(left);
    });
    main.querySelectorAll('progress').forEach((p) => {
      p.value = Math.min(1, Math.max(0, (now - p.dataset.from) / Math.max(1, p.dataset.to - p.dataset.from)));
    });
    const left = state.serveAt - now;
    $('serveLabel').textContent = 'Dinner at ' + day(state.serveAt) + hm(state.serveAt);
    $('serveCount').textContent = left > 0 ? S.duration(left) : '';
    $('clock').textContent = hm(now);
  }
  function tick() {
    const now = Date.now(), items = S.plan(state);
    alerts(items.filter((i) => !i.doneAt), now);
    const editing = main.contains(document.activeElement) && document.activeElement.tagName === 'INPUT';
    if (!editing && sig(items, now) !== signature) render(); else paint(now);
  }

  // Heavy snow behind the panels, and a lighter flurry in front of them.
  function snow(id, count, maxSize, maxOpacity) {
    for (let i = 0; i < count; i++) {
      const f = document.createElement('i'), size = 2 + Math.random() * maxSize, secs = 7 + Math.random() * 10;
      f.style.cssText = `left:${Math.random() * 104 - 4}%;width:${size}px;height:${size}px;opacity:${maxOpacity * (0.4 + Math.random() * 0.6)};--drift:${Math.random() * 140 - 40}px;animation-duration:${secs}s;animation-delay:${-Math.random() * secs}s`;
      $(id).append(f);
    }
  }
  snow('snow', 130, 8, 0.95);
  snow('flurry', 45, 5, 0.55);

  const TAGLINES = [
    'Yes, he built an app for this.',
    'Other people just wing it.',
    'Now on version 15. For one dinner.',
    'Every sprout accounted for.',
    'It works offline, unlike Alan.',
    'Tested more thoroughly than the gravy.',
    'Slagging accepted after the washing up.',
    'A turkey, a ham and a deployment pipeline.',
    'Delia never needed a service worker.',
    'Please direct complaints to the chef.'
  ];
  const HELP = [
    'This might be easier if Bríd, Cara or Emma gave a hand.',
    'Helpers needed: 3. Helpers found: 0. Looking at you, Bríd, Cara and Emma.',
    'Bríd, Cara, Emma: the sprouts won’t drain themselves.',
    'Still waiting on Bríd, Cara or Emma to offer. Any minute now.'
  ];
  let line = Math.floor(Math.random() * TAGLINES.length * 2), help = 0;
  // Every other line asks for help. In the last half hour before dinner, all of them do.
  const nextLine = () => {
    const left = state.serveAt - Date.now(), frantic = left > 0 && left < 30 * S.MIN;
    $('tagline').textContent = frantic || line % 2 ? HELP[help++ % HELP.length] : TAGLINES[(line >> 1) % TAGLINES.length];
    line++;
  };
  nextLine();
  setInterval(nextLine, 30000);

  render();
  keepAwake();
  setInterval(tick, 500);
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
})();
