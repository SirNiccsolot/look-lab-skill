/*
 * Look lab card: drop-in, no build step, works with any web app.
 *
 * Add one line to your app's page while you use the lab (with lab-server.mjs running):
 *   <script src="http://127.0.0.1:4400/lab-card.js"></script>
 *
 * In your app, gate each idea so that with its switch off the app looks exactly as it does today:
 *   CSS:  :root.idea-big-buttons .btn { padding: 14px 20px; }
 *   JS:   if (window.lab?.on('big-buttons')) { ... }
 *         window.addEventListener('lab:change', () => rerender());   // switches changed
 *
 * URL extras: ?labhide hides the card (for pictures); ?labset=a,b,-c turns switches on/off for that page only.
 * Hold the ` key (or the Compare button) to see the app with every idea off.
 */
(() => {
  if (window.__lookLab) return;
  window.__lookLab = true;

  const script = document.currentScript;
  const SERVER = (script && script.dataset.server) || (script && script.src ? new URL(script.src).origin : 'http://127.0.0.1:4400');
  const params = new URLSearchParams(location.search);
  const HIDE = params.has('labhide');
  const LS = 'looklab.';
  const load = (k, d) => {
    try {
      const v = localStorage.getItem(LS + k);
      return v == null ? d : JSON.parse(v);
    } catch {
      return d;
    }
  };
  const save = (k, v) => {
    try {
      localStorage.setItem(LS + k, JSON.stringify(v));
    } catch {
      /* not remembered */
    }
  };

  // ---------------------------------------------------------------- switches (work before the ideas load)
  let switches = load('switches', {});
  const urlSet = {};
  for (const part of (params.get('labset') || '').split(',').filter(Boolean)) {
    if (part.startsWith('-')) urlSet[part.slice(1)] = false;
    else urlSet[part] = true;
  }
  const hasUrlSet = Object.keys(urlSet).length > 0;
  let peek = false;
  const isOn = (id) => (id in urlSet ? urlSet[id] : !!switches[id]);
  function applyClasses() {
    const root = document.documentElement;
    for (const c of [...root.classList]) if (c.startsWith('idea-')) root.classList.remove(c);
    if (!peek) {
      const ids = new Set([...Object.keys(switches), ...Object.keys(urlSet)]);
      for (const id of ids) if (isOn(id)) root.classList.add('idea-' + id);
    }
    window.dispatchEvent(new CustomEvent('lab:change'));
  }

  // ---------------------------------------------------------------- state
  const S = {
    loaded: false,
    error: '',
    round: 0,
    ideas: [],
    shipped: new Set(),
    marks: {},
    step: load('step', 0),
    open: load('open', true),
    compact: false,
    list: false,
    filter: 'review',
    otherLists: false,
    noteFor: null,
    reviewAtLoad: null,
  };
  const vk = (i) => i.vkey || i.id;
  const ideaById = (id) => S.ideas.find((i) => i.id === id);

  function setSwitch(id, on) {
    const idea = ideaById(id);
    if (on && idea && idea.group) for (const o of S.ideas) if (o.group === idea.group && o.id !== id) delete switches[o.id];
    if (on) switches[id] = true;
    else delete switches[id];
    delete urlSet[id];
    if (!hasUrlSet) save('switches', switches);
    applyClasses();
    render();
  }

  window.lab = {
    on: (id) => !peek && isOn(id),
    set: (id, on) => setSwitch(id, on),
    get ideas() {
      return S.ideas;
    },
  };
  applyClasses();

  // ---------------------------------------------------------------- server
  async function fetchAll() {
    try {
      const [ideas, marks] = await Promise.all([
        fetch(SERVER + '/ideas').then((r) => (r.ok ? r.json() : Promise.reject(new Error('No lab/ideas.json yet')))),
        fetch(SERVER + '/marks').then((r) => r.json()),
      ]);
      S.round = ideas.round || 0;
      S.shipped = new Set(ideas.shipped || []);
      S.ideas = (ideas.ideas || []).filter((i) => i && i.id);
      S.marks = marks.marks || {};
      S.error = '';
    } catch (e) {
      S.error = `Can't reach the lab helper at ${SERVER}. Run: node ~/.claude/skills/look-lab/lab/lab-server.mjs in your project folder. (${e.message || e})`;
    }
    S.loaded = true;
    render();
  }

  async function setMark(key, change) {
    const before = S.marks[key];
    const next = { ...(before || {}) };
    if ('v' in change) {
      if (change.v) next.v = change.v;
      else delete next.v;
    }
    if ('note' in change) {
      if (change.note) next.note = change.note;
      else delete next.note;
    }
    if (next.v || next.note) S.marks[key] = next;
    else delete S.marks[key];
    render();
    try {
      const r = await fetch(SERVER + '/marks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key, ...('v' in change ? { v: change.v || null } : {}), ...('note' in change ? { note: change.note || '' } : {}) }),
      });
      if (!r.ok) throw new Error((await r.json()).error || r.status);
      S.marks = (await r.json()).marks || {};
      S.error = '';
    } catch (e) {
      if (before) S.marks[key] = before;
      else delete S.marks[key];
      S.error = `Your mark wasn't saved: the lab helper didn't answer (${e.message || e}). Is lab-server.mjs running?`;
    }
    render();
  }

  // ---------------------------------------------------------------- lists
  // Ideas that are in the lab at all: not shipped, not dropped.
  const active = () => S.ideas.filter((i) => !i.dropped && !S.shipped.has(i.id));
  const markOf = (i) => (S.marks[vk(i)] || {}).v;
  // What needs review is decided once when marks load, so the card never jumps under your pointer.
  function reviewList() {
    if (!S.reviewAtLoad && S.loaded && !S.error) S.reviewAtLoad = new Set(active().filter((i) => !markOf(i)).map(vk));
    if (!S.reviewAtLoad) return [];
    return active().filter((i) => S.reviewAtLoad.has(vk(i)));
  }
  const waitingList = (review) => active().filter((i) => (markOf(i) === 'keep' || markOf(i) === 'change') && !review.includes(i));
  const parkedList = () => active().filter((i) => markOf(i) === 'later');

  const WORD = { keep: 'Keep', change: 'Change', drop: 'Drop', later: 'Saved for later' };
  const WAIT_WORD = { keep: 'Kept · ships in your next update', change: 'Change · Claude is working on it' };
  const FILTERS = [
    ['round', () => `All of round ${S.round}`],
    ['open', () => 'Not marked'],
    ['keep', () => 'Keep'],
    ['change', () => 'Change'],
    ['drop', () => 'Drop'],
    ['later', () => 'Saved for later'],
    ['all', () => 'Everything'],
  ];

  // ---------------------------------------------------------------- render
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const host = document.createElement('div');
  host.id = 'look-lab';
  const root = host.attachShadow({ mode: 'open' });

  function ideaView(idea, i, n) {
    const key = vk(idea);
    const mark = S.marks[key] || {};
    const on = isOn(idea.id);
    const list = (title, items) => (items && items.length ? `<div><span>${title}</span><ul>${items.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div>` : '');
    const showNote = S.noteFor === key || mark.note;
    return `
      <div class="idea">
        <div class="idea-top">
          <span class="meta">${i + 1} of ${n}${idea.area ? ' · ' + esc(idea.area) : ''}${idea.kind ? ' · ' + esc(idea.kind) : ''}</span>
          ${mark.v ? `<span class="badge ${mark.v}">${WORD[mark.v]}</span>` : ''}
        </div>
        <h3>${esc(idea.title)}</h3>
        ${idea.now ? `<p class="now"><span>What changed</span> ${esc(idea.now)}</p>` : ''}
        ${idea.his ? `<p class="his"><span>Your idea</span> ${esc(idea.his)}</p>` : ''}
        ${idea.changed ? `<p class="why">${esc(idea.changed)}</p>` : ''}
        ${idea.what ? `<p class="what">${esc(idea.what)}</p>` : ''}
        ${idea.when ? `<p class="where"><span>When you'd use it</span> ${esc(idea.when)}</p>` : ''}
        ${idea.where ? `<p class="where"><span>Where</span> ${esc(idea.where)}</p>` : ''}
        ${idea.steps && idea.steps.length ? `<ol class="steps">${idea.steps.map((t) => `<li>${esc(t)}</li>`).join('')}</ol>` : ''}
        ${(idea.pros && idea.pros.length) || (idea.cons && idea.cons.length) ? `<div class="pc">${list('Pros', idea.pros)}${list('Cons', idea.cons)}</div>` : ''}
        <div class="row">
          <button class="btn primary" data-act="show">Show me</button>
          <label class="switch" title="${on ? 'On. Switch it off to see the page without it.' : 'Off. Switch it on to try it.'}">
            <input type="checkbox" data-act="toggle" data-id="${esc(idea.id)}" ${on ? 'checked' : ''}>
            <span class="track"></span>${on ? 'On' : 'Off'}
          </label>
          ${idea.group && !on ? `<span class="hint">Switching it on turns the others in its group off</span>` : ''}
        </div>
        <div class="row verdicts" role="group" aria-label="Your mark">
          ${['keep', 'change', 'drop'].map((v) => `<button class="btn v-${v} ${mark.v === v ? 'on' : ''}" aria-pressed="${mark.v === v}" data-act="mark" data-v="${v}">${WORD[v]}</button>`).join('')}
          <button class="btn v-later ${mark.v === 'later' ? 'on' : ''}" aria-pressed="${mark.v === 'later'}" data-act="mark" data-v="later"
            title="${mark.v === 'later' ? 'Click again to take it off Saved for later' : "Not now, but don't lose it"}">${mark.v === 'later' ? 'Saved for later' : 'Save for later'}</button>
          <button class="link" data-act="note">${mark.note ? 'Edit note' : 'Add a note'}</button>
        </div>
        ${showNote ? `<textarea class="note" rows="2" placeholder="What to change, in your words" data-key="${esc(key)}">${esc(mark.note || '')}</textarea>` : ''}
      </div>`;
  }

  function listView(review, waiting, current) {
    const f = S.filter;
    let body;
    if (f === 'waiting') {
      body =
        `<p class="line">Nothing here needs you. Kept ideas go into your next update; Claude is still changing the others, and they come back under To review when they're ready.</p>` +
        waiting
          .map((i) => {
            const m = S.marks[vk(i)] || {};
            return `<div class="item" title="${esc(m.note ? 'Your note: ' + m.note : i.what)}"><span class="name static">${esc(i.title)}<span class="kind">${WAIT_WORD[m.v]}</span></span></div>`;
          })
          .join('');
    } else {
      const shown = S.ideas.filter((i) => {
        if (S.shipped.has(i.id)) return f === 'all';
        if (f === 'all') return true;
        if (f === 'review') return review.includes(i);
        if (f === 'round') return i.round === S.round;
        if (i.dropped) return f === 'drop';
        const v = markOf(i);
        return f === 'open' ? !v : v === f;
      });
      const groups = [];
      for (const i of shown) {
        const a = S.shipped.has(i.id) ? 'In the app' : i.dropped ? 'Dropped' : i.area || 'Ideas';
        let g = groups.find((x) => x.a === a);
        if (!g) groups.push((g = { a, rows: [] }));
        g.rows.push(i);
      }
      body = groups.length
        ? groups
            .map(
              (g) =>
                `<section><h4>${esc(g.a)}</h4>${g.rows
                  .map((i) => {
                    const v = markOf(i);
                    const idx = review.indexOf(i);
                    const locked = i.dropped || S.shipped.has(i.id);
                    return `<div class="item ${i === current ? 'here' : ''}">
                      ${locked ? '<span class="gap"></span>' : `<label class="switch small"><input type="checkbox" data-act="toggle" data-id="${esc(i.id)}" ${isOn(i.id) ? 'checked' : ''} aria-label="${esc(i.title)}"><span class="track"></span></label>`}
                      <button class="name" data-act="goto" data-i="${idx}" ${idx < 0 ? 'disabled' : ''} title="${esc(i.what || '')}">${esc(i.title)}</button>
                      ${v === 'later' ? `<button class="link" data-act="bringback" data-key="${esc(vk(i))}">Bring back</button>` : v ? `<span class="badge ${v}">${WORD[v]}</span>` : ''}
                    </div>`;
                  })
                  .join('')}</section>`,
            )
            .join('')
        : `<p class="line">${f === 'review' ? 'Nothing waits for your review.' : 'Nothing here yet.'}</p>`;
    }
    const chips =
      `<button class="chip ${f === 'review' ? 'on' : ''}" data-act="filter" data-f="review">To review</button>` +
      (waiting.length ? `<button class="chip ${f === 'waiting' ? 'on' : ''}" data-act="filter" data-f="waiting">Kept or being worked on</button>` : '') +
      (S.otherLists || FILTERS.some(([id]) => id === f)
        ? FILTERS.map(([id, label]) => `<button class="chip ${f === id ? 'on' : ''}" data-act="filter" data-f="${id}">${esc(label())}</button>`).join('')
        : `<button class="link" data-act="otherlists">Other lists</button>`);
    return `<aside class="card list" aria-label="All ideas">
      <div class="head"><strong>All ideas</strong><button class="x" data-act="closelist" aria-label="Close the list">×</button></div>
      <div class="chips">${chips}</div>${body}</aside>`;
  }

  function render() {
    if (HIDE) return;
    if (!S.open) {
      root.innerHTML = `<style>${CSS}</style><button class="pill" data-act="open" title="Look lab. Hold \` to compare with every idea off."><span class="dot"></span>Lab</button>`;
      return;
    }
    const review = reviewList();
    const waiting = waitingList(review);
    const parked = parkedList();
    const step = Math.min(Math.max(0, S.step), Math.max(0, review.length - 1));
    const idea = review[step];
    const marked = review.filter((i) => markOf(i)).length;
    const count = !S.loaded ? 'loading…' : review.length ? `${marked} of ${review.length} marked` : 'nothing to review';
    const main = !S.loaded
      ? ''
      : idea
        ? ideaView(idea, step, review.length)
        : `<div class="idea"><h3>Nothing waits for your review</h3><p class="what">Everything in this round is marked. What you kept and what Claude is still changing is in the line below.</p></div>`;
    // Keep what's being typed in the note box if the card redraws (a saved mark answering, say).
    const oldTa = root.querySelector('textarea.note');
    const typed = oldTa && { key: oldTa.dataset.key, value: oldTa.value, at: oldTa.selectionStart, focused: root.activeElement === oldTa };
    root.innerHTML = `<style>${CSS}</style>
      <aside class="card main ${peek ? 'peeking' : ''} ${S.compact ? 'compact' : ''}" aria-label="Look lab">
        <div class="head">
          <strong>Look lab</strong>
          <span class="count">${S.round ? `Round ${S.round} · ` : ''}${count}</span>
          <button class="link size" data-act="compact">${S.compact ? 'Details' : 'Smaller'}</button>
          <button class="x" data-act="fold" aria-label="Fold the lab away" title="Fold away">–</button>
        </div>
        ${S.error ? `<p class="err" role="alert">${esc(S.error)}</p>` : ''}
        <button class="compare ${peek ? 'on' : ''}" data-act="peek">${peek ? 'Showing the app with every idea off' : 'Hold to compare with today'}<span class="key">or hold \`</span></button>
        ${main}
        <div class="nav">
          <button class="btn" data-act="back" ${step === 0 ? 'disabled' : ''}>‹ Back</button>
          <button class="link" data-act="list" aria-expanded="${S.list}">All ideas</button>
          <button class="btn" data-act="next" ${step >= review.length - 1 ? 'disabled' : ''}>Next ›</button>
        </div>
        ${parked.length ? `<button class="link sub" data-act="showlist" data-f="later">${parked.length} saved for later</button>` : ''}
        ${waiting.length ? `<button class="link sub" data-act="showlist" data-f="waiting" title="Ideas you kept and Change ideas Claude hasn't finished. Nothing here needs you.">${waiting.length} kept or being worked on</button>` : ''}
      </aside>
      ${S.list ? listView(review, waiting, idea) : ''}`;
    const ta = root.querySelector('textarea.note');
    if (ta && typed && typed.key === ta.dataset.key && typed.focused) {
      ta.value = typed.value;
      ta.focus();
      ta.selectionStart = ta.selectionEnd = typed.at;
    } else if (ta && S.noteFor === ta.dataset.key) {
      ta.focus();
      ta.selectionStart = ta.value.length;
    }
  }

  // ---------------------------------------------------------------- events
  const current = () => {
    const review = reviewList();
    return review[Math.min(Math.max(0, S.step), Math.max(0, review.length - 1))];
  };
  const setStep = (n) => {
    S.step = n;
    S.compact = false;
    S.noteFor = null;
    save('step', n);
    render();
  };
  root.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el || el.matches('input')) return;
    const act = el.dataset.act;
    const idea = current();
    if (act === 'open' || act === 'fold') {
      S.open = act === 'open';
      save('open', S.open);
      return render();
    }
    if (act === 'compact') return (S.compact = !S.compact), render();
    if (act === 'back') return setStep(S.step - 1);
    if (act === 'next') return setStep(S.step + 1);
    if (act === 'goto') return setStep(Number(el.dataset.i));
    if (act === 'list') return (S.list = !S.list), (S.filter = 'review'), render();
    if (act === 'closelist') return (S.list = false), render();
    if (act === 'showlist') return (S.list = true), (S.filter = el.dataset.f), render();
    if (act === 'filter') return (S.filter = el.dataset.f), render();
    if (act === 'otherlists') return (S.otherLists = true), render();
    if (act === 'bringback') return setMark(el.dataset.key, { v: null });
    if (!idea) return;
    const key = vk(idea);
    if (act === 'mark') {
      const v = el.dataset.v;
      const was = (S.marks[key] || {}).v;
      if (v === 'change' && was !== 'change') (S.noteFor = key), (S.compact = false);
      return setMark(key, { v: was === v ? null : v });
    }
    if (act === 'note') return (S.noteFor = S.noteFor === key ? null : key), (S.compact = false), render();
    if (act === 'show') {
      setSwitch(idea.id, true);
      for (const w of idea.with || []) setSwitch(w, true);
      S.compact = true;
      render();
      if (idea.go && idea.go !== location.pathname + location.search) location.href = idea.go;
    }
  });
  root.addEventListener('change', (e) => {
    const el = e.target;
    if (el.dataset && el.dataset.act === 'toggle') setSwitch(el.dataset.id, el.checked);
  });
  root.addEventListener(
    'blur',
    (e) => {
      const ta = e.target;
      if (!ta.matches || !ta.matches('textarea.note')) return;
      const key = ta.dataset.key;
      S.noteFor = null;
      if ((ta.value || '') !== ((S.marks[key] || {}).note || '')) setMark(key, { note: ta.value });
      else render();
    },
    true,
  );
  const setPeek = (on) => {
    if (peek === on) return;
    peek = on;
    applyClasses();
    render();
  };
  root.addEventListener('pointerdown', (e) => {
    const el = e.target.closest('[data-act="peek"]');
    if (!el) return;
    el.setPointerCapture(e.pointerId);
    setPeek(true);
  });
  root.addEventListener('pointerup', () => setPeek(false));
  root.addEventListener('pointercancel', () => setPeek(false));
  const typing = (e) => {
    const t = e.composedPath()[0];
    return t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
  };
  window.addEventListener('keydown', (e) => e.key === '`' && !e.repeat && !typing(e) && setPeek(true));
  window.addEventListener('keyup', (e) => e.key === '`' && setPeek(false));
  window.addEventListener('blur', () => setPeek(false));

  // ---------------------------------------------------------------- styles (inside the shadow root, so they never touch your app)
  const CSS = `
    :host { all: initial; }
    * { box-sizing: border-box; font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; }
    .card, .pill {
      --bg: #ffffff; --fg: #1d1d1f; --muted: #6b6b72; --line: #e4e4e8; --soft: #f4f4f6; --accent: #4f46e5;
      --keep: #15803d; --keep-bg: #dcfce7; --change: #b45309; --change-bg: #fef3c7; --drop: #b91c1c; --drop-bg: #fee2e2; --later: #475569; --later-bg: #e2e8f0;
      color: var(--fg); font-size: 13px; line-height: 1.45;
    }
    @media (prefers-color-scheme: dark) {
      .card, .pill {
        --bg: #1c1c1f; --fg: #f2f2f4; --muted: #a1a1aa; --line: #34343a; --soft: #26262b; --accent: #818cf8;
        --keep: #4ade80; --keep-bg: #14532d; --change: #fbbf24; --change-bg: #451a03; --drop: #f87171; --drop-bg: #450a0a; --later: #cbd5e1; --later-bg: #334155;
      }
    }
    .card { position: fixed; z-index: 2147483000; bottom: 16px; background: var(--bg); border: 1px solid var(--line); border-radius: 14px;
      box-shadow: 0 12px 40px rgba(0,0,0,.18); padding: 12px 14px; overflow: auto; max-height: calc(100vh - 32px); }
    .main { left: 16px; width: 360px; }
    .main.peeking { opacity: .25; }
    .list { left: 392px; width: 320px; }
    @media (max-width: 760px) { .main { width: calc(100vw - 32px); } .list { left: 16px; width: calc(100vw - 32px); bottom: 16px; } }
    .pill { position: fixed; z-index: 2147483000; left: 16px; bottom: 16px; display: flex; align-items: center; gap: 6px; padding: 7px 12px;
      background: var(--bg); border: 1px solid var(--line); border-radius: 999px; box-shadow: 0 6px 20px rgba(0,0,0,.15); cursor: pointer; font-weight: 600; }
    .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--accent); }
    .head { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
    .head strong { font-size: 14px; }
    .count { color: var(--muted); font-size: 12px; flex: 1; }
    .x { border: 0; background: none; color: var(--muted); font-size: 18px; line-height: 1; cursor: pointer; padding: 0 4px; }
    .err { background: var(--drop-bg); color: var(--drop); border-radius: 8px; padding: 8px 10px; margin: 0 0 8px; }
    .compare { width: 100%; display: flex; justify-content: space-between; align-items: center; border: 1px solid var(--line); background: var(--soft);
      color: var(--fg); border-radius: 8px; padding: 6px 10px; cursor: pointer; font-size: 12px; user-select: none; touch-action: none; }
    .compare.on { border-color: var(--accent); }
    .key { color: var(--muted); }
    .idea { border-top: 1px solid var(--line); margin-top: 10px; padding-top: 10px; }
    .idea-top { display: flex; justify-content: space-between; align-items: center; }
    .meta { color: var(--muted); font-size: 12px; }
    h3 { font-size: 15px; margin: 4px 0 6px; }
    p { margin: 0 0 6px; }
    .now, .his, .where { color: var(--fg); }
    .now span, .his span, .where span, .pc span { display: block; font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: .04em; color: var(--muted); }
    .now { background: var(--soft); border-left: 3px solid var(--accent); border-radius: 6px; padding: 6px 8px; }
    .why { color: var(--muted); font-style: italic; }
    .steps { margin: 4px 0 8px; padding-left: 20px; }
    .steps li { margin-bottom: 2px; }
    .pc { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 8px; }
    .pc ul { margin: 2px 0 0; padding-left: 16px; }
    .row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 8px; }
    .btn { border: 1px solid var(--line); background: var(--bg); color: var(--fg); border-radius: 8px; padding: 5px 10px; cursor: pointer; font-size: 13px; }
    .btn:disabled { opacity: .4; cursor: default; }
    .btn.primary { background: var(--accent); border-color: var(--accent); color: #fff; }
    .v-keep.on { background: var(--keep-bg); border-color: var(--keep); color: var(--keep); font-weight: 600; }
    .v-change.on { background: var(--change-bg); border-color: var(--change); color: var(--change); font-weight: 600; }
    .v-drop.on { background: var(--drop-bg); border-color: var(--drop); color: var(--drop); font-weight: 600; }
    .v-later.on { background: var(--later-bg); border-color: var(--later); color: var(--later); font-weight: 600; }
    .badge { font-size: 11px; font-weight: 600; border-radius: 999px; padding: 1px 8px; }
    .badge.keep { background: var(--keep-bg); color: var(--keep); }
    .badge.change { background: var(--change-bg); color: var(--change); }
    .badge.drop { background: var(--drop-bg); color: var(--drop); }
    .badge.later { background: var(--later-bg); color: var(--later); }
    .link { border: 0; background: none; color: var(--accent); cursor: pointer; font-size: 12px; padding: 2px 4px; }
    .hint { color: var(--muted); font-size: 12px; }
    .note { width: 100%; margin-top: 8px; border: 1px solid var(--line); border-radius: 8px; padding: 6px 8px; background: var(--soft); color: var(--fg); font-size: 13px; resize: vertical; }
    .switch { display: inline-flex; align-items: center; gap: 6px; cursor: pointer; font-size: 12px; color: var(--muted); }
    .switch input { position: absolute; opacity: 0; width: 1px; height: 1px; }
    .track { width: 30px; height: 18px; border-radius: 999px; background: var(--line); position: relative; transition: background .15s; }
    .track::after { content: ""; position: absolute; top: 2px; left: 2px; width: 14px; height: 14px; border-radius: 50%; background: #fff; transition: transform .15s; box-shadow: 0 1px 2px rgba(0,0,0,.3); }
    .switch input:checked + .track { background: var(--accent); }
    .switch input:checked + .track::after { transform: translateX(12px); }
    .switch input:focus-visible + .track { outline: 2px solid var(--accent); outline-offset: 2px; }
    .switch.small .track { width: 26px; height: 16px; }
    .switch.small .track::after { width: 12px; height: 12px; }
    .switch.small input:checked + .track::after { transform: translateX(10px); }
    .nav { display: flex; justify-content: space-between; align-items: center; border-top: 1px solid var(--line); margin-top: 10px; padding-top: 10px; }
    .sub { display: block; margin-top: 6px; color: var(--muted); }
    .compact .idea > :not(.idea-top):not(h3):not(.row):not(.note), .compact .compare { display: none; }
    .line { color: var(--muted); font-size: 12px; }
    .chips { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 8px; }
    .chip { border: 1px solid var(--line); background: var(--bg); color: var(--fg); border-radius: 999px; padding: 2px 10px; font-size: 12px; cursor: pointer; }
    .chip.on { background: var(--accent); border-color: var(--accent); color: #fff; }
    section h4 { font-size: 11px; text-transform: uppercase; letter-spacing: .04em; color: var(--muted); margin: 10px 0 4px; }
    .item { display: flex; align-items: center; gap: 8px; padding: 4px 6px; border-radius: 6px; }
    .item.here { background: var(--soft); }
    .gap { width: 26px; }
    .name { flex: 1; text-align: left; border: 0; background: none; color: var(--fg); cursor: pointer; font-size: 13px; padding: 0; }
    .name:disabled { cursor: default; color: var(--muted); }
    .name.static { cursor: default; }
    .kind { display: block; font-size: 11px; color: var(--muted); }
  `;

  // ---------------------------------------------------------------- start
  const mount = () => {
    if (!HIDE) document.body.appendChild(host);
    render();
    fetchAll();
  };
  if (document.body) mount();
  else document.addEventListener('DOMContentLoaded', mount);
})();
