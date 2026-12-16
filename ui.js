(() => {
  const KEY = 'syon.ask.v1';
  const $ = s => document.querySelector(s);
  const el = (tag, cls) => { const n = document.createElement(tag); if (cls) n.className = cls; return n; };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const body = document.body, thread = $('#thread'), input = $('#in'), clearBtn = $('#clear'), toast = $('#toast');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const EASE = 'cubic-bezier(.22,.8,.2,1)';

  const S = { turns: [], busy: false, prompt: null, text: '', hintTimer: 0, recall: -1 };

  // ---------- memory: questions live in this browser ----------
  function load() { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify({ turns: S.turns.slice(-40), last: Date.now() })); } catch {} }

  // ---------- prompt ----------
  function newPrompt() {
    const p = el('div', 'prompt');
    p.innerHTML = '<span class="txt"><span class="chars"></span><i class="caret"></i></span>';
    thread.appendChild(p);
    S.prompt = p;
    S.text = '';
    S.spans = [];
    if (input.value) renderTyped(input.value.replace(/\n/g, ''));
    return p;
  }

  function renderTyped(text) {
    const p = S.prompt; if (!p) return;
    const chars = p.querySelector('.chars');
    const before = body.classList.contains('empty') ? p.querySelector('.txt').getBoundingClientRect().left : null;

    let i = 0; const prev = S.text;
    while (i < prev.length && i < text.length && prev[i] === text[i]) i++;
    while (S.spans.length > i) S.spans.pop().remove();
    for (let k = i; k < text.length; k++) {
      const s = el('span', 'c new');
      s.textContent = text[k];
      s.addEventListener('animationend', () => s.classList.remove('new'), { once: true });
      chars.appendChild(s); S.spans.push(s);
    }
    const known = window.Engine.recognize(text);
    S.spans.forEach((s, k) => s.classList.toggle('k', !!known[k]));
    S.text = text;

    p.classList.toggle('typing', true);
    clearTimeout(S.typeT); S.typeT = setTimeout(() => p.classList.remove('typing'), 650);
    if (text) hideHint();
    else if (prev && body.classList.contains('empty')) showHint(2500);
    // typing while the prompt is out of view brings it back
    if (text && !prev) {
      const r = p.getBoundingClientRect();
      if (r.bottom > innerHeight - 40 || r.top < 80) scrollToY(scrollY + r.top - innerHeight * .6, 700);
    }

    // keep centred text gliding instead of jumping as it grows
    if (before !== null && !reduce) {
      const dx = before - p.querySelector('.txt').getBoundingClientRect().left;
      if (Math.abs(dx) > .5) p.animate([{ transform: `translateX(${dx}px)` }, { transform: 'none' }], { duration: 240, easing: EASE });
    }
  }

  // ---------- hint: a small floating card, never under the caret ----------
  // It appears while the page is still empty, steps aside the moment someone
  // types, and comes back if they stall with nothing typed.
  const hint = el('div', 'hint');
  hint.setAttribute('role', 'note');
  const UP = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M6 10V2.5M2.75 5.5 6 2.25 9.25 5.5"/></svg>';
  hint.innerHTML = '<span class="hint-txt">No idea? Try</span>' +
    ['projects', 'experience', 'skills'].map(q => `<button type="button" data-q="${q}" tabindex="-1" title="Types “${q}” into the prompt">${q}${UP}</button>`).join('');
  hint.querySelectorAll('button').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); hideHint(); typeAndAsk(b.dataset.q); }));
  body.appendChild(hint);
  function setHint(on) {
    hint.classList.toggle('on', on);
    hint.querySelectorAll('button').forEach(b => (b.tabIndex = on ? 0 : -1));
  }
  function showHint(delay = 1600) {
    clearTimeout(S.hintTimer);
    S.hintTimer = setTimeout(() => {
      if (body.classList.contains('empty') && !S.text && !S.busy && !body.classList.contains('cv-open')) setHint(true);
    }, reduce ? 0 : delay);
  }
  function hideHint() {
    clearTimeout(S.hintTimer);
    setHint(false);
    // still nothing asked? offer it again once they've paused with an empty prompt
    if (body.classList.contains('empty') && !S.busy) S.hintTimer = setTimeout(() => { if (!S.text) showHint(0); }, 4000);
  }

  // ---------- answers ----------
  const DPR = Math.min(devicePixelRatio || 1, 2);
  const scenes = new Set();
  const io = new IntersectionObserver(es => es.forEach(e => (e.target._scene.visible = e.isIntersecting)), { rootMargin: '80px' });

  function wrapWords(node, d, step) {
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    const texts = []; while (walker.nextNode()) texts.push(walker.currentNode);
    texts.forEach(t => {
      const frag = document.createDocumentFragment();
      t.textContent.split(/(\s+)/).forEach(part => {
        if (!part) return;
        if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
        const w = el('span', 'w'); w.textContent = part; w.style.setProperty('--d', d + 'ms'); d += step;
        frag.appendChild(w);
      });
      t.replaceWith(frag);
    });
    return d;
  }

  // ---------- plain output, with a voice ----------
  // Answers are plain text told by a narrator who knows Syon's work and has opinions about it.
  // No em dashes anywhere. While typing, it sometimes picks a word, deletes it and chooses a better one.
  const strip = h => h.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').trim();
  const undash = t => t
    .replace(/\s+—\s+([^—\n]{3,80}?)\s+—\s+/g, ' ($1) ')     // paired dashes become brackets
    .replace(/(\w)[–—](\w)/g, '$1-$2')                         // unit–incident
    .replace(/(\w+)\s+–\s+(\w+ \d{4})/g, '$1 to $2')          // July – September 2026
    .replace(/\s*[—–]\s*/g, ', ')
    .replace(/,\s*,/g, ',').replace(/,\s*([.:;])/g, '$1');
  const pick = (list, seed) => list[seed % list.length];
  const hash = t => [...t].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

  function facts(html) {           // "July – September 2026 · Chicago, IL · Python, pandas"
    const parts = strip(html).split(/\s·\s/);
    if (parts.length < 2) return strip(html);
    const stack = /\d{4}/.test(parts[parts.length - 1]) ? '' : parts.pop();
    const out = [];
    for (const p of parts) {
      if (/\d{4}/.test(p)) out.push(p);
      else if (p === 'Independent') out.unshift('Built on his own');
      else if (/, [A-Z]{2}$/.test(p)) out.push(`out of ${p}`);
      else out.unshift(`Built for ${/hackathon/i.test(p) ? 'the ' : ''}${p}`);
    }
    return `${out.join(', ')}.${stack ? ` Mostly ${stack}.` : ''}`;
  }

  function voice(blocks) {
    const lead = blocks.find(b => b.t === 'lead');
    const L = lead ? strip(lead.html) : '';
    const all = blocks.map(b => b.html || (b.items || []).join(' ')).join(' ');
    const seed = hash(L);
    let m;
    if (/^Hi\b/.test(L)) return { open: pick(["Hey. I know Syon's work better than he'd like. Go on, ask.", "Hi. Ask me anything about Syon, I've read all of it."], seed), skipLead: true };
    if (/^Nothing on/.test(L)) return { open: pick(["Honestly? I've got nothing on that.", "That one's not in my notes, and I'd rather not make it up."], seed), skipLead: true };
    if ((m = L.match(/^(.+?) at (.+?)\.$/))) return { open: pick([`Ah, ${m[2]}. Good one to ask about. He was a ${m[1]} there.`, `${m[2]}. He joined as a ${m[1]}, and here's what actually happened.`], seed), skipLead: true,
      close: /baseline/.test(all) ? pick(["Ask me about the baseline. That's the part he's proudest of.", "The number to remember is the baseline one."], seed) : '' };
    if ((m = L.match(/^(.+?) — yes, in (.+)\.$/))) return { open: `Yes, ${m[1]} shows up in ${m[2]}.`, skipLead: true };
    if ((m = L.match(/^(\w[\w ]*?)\s+—\s+(.+)$/)) && window.KB.projects.some(p => p.name === m[1])) { const what = m[2].replace(/^an? /i, x => x.toLowerCase());
      return { open: pick([`${m[1]}. One of my favourites. It's ${what}`, `Okay, ${m[1]}. Picture ${what}`], seed), skipLead: true }; }
    if (/^Python/.test(L)) return { open: "The short version: ", inline: true, close: "Ask what he built with them; the list is the boring part." };
    if (/^Three things/.test(L)) return { open: "Fair question. Here's my case.", skipLead: true, close: "That's three. I could keep going." };
    if (/projects/.test(L)) return { open: "He builds a lot. These are the ones worth your time." , skipLead: true };
    if (/email/.test(L)) return { open: "Easiest is email. He actually reads it.", skipLead: true };
    return { open: '' };
  }

  // bullet lists become told in order: "First he…", "Then he…", "And he…"; reasons become "One, two, three"
  const lower = t => t[0].toLowerCase() + t.slice(1);
  function story(items) {
    const n = items.length;
    if (items.every(t => /^He /.test(t))) return items.map((t, i) => `${['One', 'Two', 'Three', 'Four', 'Five'][i] || 'Also'}, ${lower(t)}`).join('\n');
    return items.map((t, i) => {
      const lead = i === 0 ? 'First' : i === n - 1 ? 'And' : 'Then';
      const as = t.match(/^As an? ([^,]+), (.*)$/);
      if (as) return `${lead} ${lower(t.slice(0, t.indexOf(',') + 1))} he ${as[2]}`.replace(/^First as/, 'As');
      if (/^[A-Z][a-z]+(ed|t|de|pped)\b/.test(t)) return `${lead} he ${lower(t)}`;
      return t;
    }).join('\n');
  }

  // an answer as typed segments: opener, facts line, steps (a small timeline), label/value pairs, closer
  function segments(blocks) {
    const vb = blocks.find(b => b.t === 'voice');
    const v = vb ? { open: vb.open, close: vb.close } : voice(blocks);
    const out = [];
    let first = true;
    if (v.open && !v.inline) out.push({ k: 'open', t: v.open });
    for (const b of blocks) {
      if (b.t === 'lead') {
        if (!v.skipLead) out.push({ k: first && !v.inline ? 'para' : 'open', t: v.inline && first ? v.open + strip(b.html) : strip(b.html) });
      }
      else if (b.t === 'text') out.push({ k: 'meta', t: facts(b.html) });
      else if (b.t === 'bullets') story(b.items.map(strip)).split('\n').forEach(t => out.push({ k: 'step', t }));
      else if (b.t === 'para') out.push({ k: 'para', t: strip(b.html) });
      else if (b.t === 'lines') b.items.forEach(h => out.push({ k: 'step', t: strip(h) }));
      else if (b.t === 'take') out.push({ k: 'take', t: strip(b.html), label: b.label || 'Recruiter’s read' });
      else if (b.t === 'rows') b.rows.forEach(r => out.push({ k: 'pair', label: strip(r.title), q: r.q, t: strip(r.meta).replace(/\s·\s/g, ', ') }));
      first = false;
    }
    if (v.close) out.push({ k: 'close', t: v.close });
    return out.map(x => ({ ...x, t: undash(x.t), label: x.label && x.k === 'pair' ? undash(x.label) : x.label }));
  }

  // ---------- names in answers become links; key numbers get a highlighter ----------
  const ENT = new Map();          // lowercased name -> { id, name, q, kind }
  (function buildEntities() {
    const K = window.KB;
    const add = (name, id, q, kind) => { if (name && !ENT.has(name.toLowerCase())) ENT.set(name.toLowerCase(), { id, name, q, kind }); };
    K.experience.forEach(e => add(e.company, 'exp:' + e.id, e.company.toLowerCase(), 'exp'));
    K.projects.forEach(p => add(p.name, 'proj:' + p.id, p.name.toLowerCase(), 'proj'));
    K.education.forEach(e => { add(e.short, 'edu:' + e.id, 'education', 'edu'); add(e.school, 'edu:' + e.id, 'education', 'edu'); });
    const skills = [...Object.values(K.skills).flat(), ...K.projects.flatMap(p => p.stack), ...K.experience.flatMap(e => e.stack)];
    skills.forEach(n => add(n, 'skill:' + n.toLowerCase(), `does he know ${n.replace(/\s*\(.*\)/, '')}`, 'skill'));
  })();
  const reEsc = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const ENT_RE = [...ENT.values()].filter(e => e.name.length > 1).map(e => e.name).sort((x, y) => y.length - x.length).map(reEsc).join('|');
  const NUM_RE = String.raw`<?\d+(?:\.\d+)?%?\s?→\s?<?\d+(?:\.\d+)?%?|\d+(?:\.\d+)?-\d+(?:\.\d+)?%|\d+(?:\.\d+)?%|\d+(?:\.\d+)?×|\d+\/\d+|\d+(?:\.\d+)?[KM](?![a-z])|\d+(?:\.\d+)?-point`;
  const RICH = new RegExp(String.raw`(?<![\w-])(${ENT_RE})(?![\w-])|(${NUM_RE})`, 'g');
  function enrich(text, found) {
    let html = '', i = 0, m;
    RICH.lastIndex = 0;
    while ((m = RICH.exec(text))) {
      html += esc(text.slice(i, m.index));
      if (m[1]) {
        const e = ENT.get(m[1].toLowerCase()); found?.add(e.id);
        html += `<button class="ent" data-q="${esc(e.q)}" tabindex="-1">${esc(m[1])}</button>`;
      } else html += `<span class="num">${esc(m[2])}</span>`;
      i = m.index + m[0].length;
    }
    return html + esc(text.slice(i));
  }
  function enrichList(text, found) {            // "Python, TypeScript, C": every item that is a known name links
    return text.split(/,\s*(?![^()]*\))/).map(item => {
      const e = ENT.get(item.trim().toLowerCase());
      if (!e) return enrich(item, found);
      found?.add(e.id);
      return `<button class="ent" data-q="${esc(e.q)}" tabindex="-1">${esc(item)}</button>`;
    }).join('<span class="sep">,</span> ');
  }

  // second thoughts: [the word it means, the plainer word it tries first]
  const RETHINK = [['fine-tuned', 'trained'], ['Lifted', 'Improved'], ['leak-audited', 'clean'], ['inspectable', 'transparent'],
    ['measures', 'checks'], ['Resolved', 'Fixed'], ['idempotent', 'safe'], ['Moved', 'Switched'], ['built', 'made'], ['Built', 'Made']];

  function shell(seg, box, groups) {             // the element a segment types into
    if (seg.k === 'step') {
      if (!groups.steps) { groups.steps = el('ol', 'o-steps'); box.appendChild(groups.steps); }
      const li = el('li'); groups.steps.appendChild(li); return li;
    }
    groups.steps = null;
    if (seg.k === 'pair') {
      if (!groups.pairs) { groups.pairs = el('div', 'o-pairs'); box.appendChild(groups.pairs); }
      const row = el('div', 'o-pair');
      const k = el(seg.q ? 'button' : 'span', 'k' + (seg.q ? ' ent' : '')); k.textContent = seg.label;
      if (seg.q) { k.dataset.q = seg.q; k.tabIndex = -1; }
      const v = el('span', 'v'); row.append(k, v); groups.pairs.appendChild(row); return v;
    }
    groups.pairs = null;
    const n = el('p', 'o-' + seg.k); if (seg.k === 'take') n.dataset.label = seg.label; box.appendChild(n); return n;
  }
  const finish = (n, seg, found) => {
    n.innerHTML = seg.k === 'pair' && !/[.:]/.test(seg.t) ? enrichList(seg.t, found) : enrich(seg.t, found);
    n.classList.add('done');
  };

  // every answer ends by pointing somewhere they haven't been yet
  const UP_ARROW = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M6 10V2.5M2.75 5.5 6 2.25 9.25 5.5"/></svg>';
  async function nextQuestion(a, blocks, found) {
    const nb = blocks.find(b => b.t === 'next'); if (!nb) return;
    const fresh = nb.items.filter(x => x.hook !== S.lastHook && !found.has(x.id) && !Dossier.has(x.id));
    const pool = fresh.length ? fresh : nb.items.filter(x => x.hook !== S.lastHook && !found.has(x.id));
    const [main, ...alts] = pool; if (!main) return;
    S.lastHook = main.hook;
    const box = el('div', 'o-ask');
    const q = el('button', 'ask-q'); q.type = 'button'; q.dataset.q = main.q; q.tabIndex = -1;
    const words = el('span'); q.append(words); box.appendChild(q);
    a.appendChild(box);
    if (reduce) words.textContent = main.hook;
    else for (const chunk of main.hook.match(/\s*\S+/g)) { words.textContent += chunk; await wait(22 + Math.random() * 30); }
    q.insertAdjacentHTML('beforeend', UP_ARROW);
    const alt = alts.slice(0, 2);
    if (alt.length) {
      const row = el('p', 'ask-alt');
      row.innerHTML = 'or ' + alt.map(x => `<button type="button" tabindex="-1" data-q="${esc(x.q)}">${esc(x.label)}</button>`).join(', ');
      box.appendChild(row);
    }
  }

  async function typeOut(a, blocks, live) {
    const box = el('div', 'out'); a.appendChild(box);
    const segs = segments(blocks), groups = {}, found = new Set();
    if (!live || reduce) {
      segs.forEach(seg => finish(shell(seg, box, groups), seg, found));
      Dossier.add(found, null);
      return render(a, blocks.filter(b => b.t === 'links' || b.t === 'follow'), live);
    }
    let rethink = null;
    for (const [good, bad] of RETHINK) {
      const si = segs.findIndex(sg => new RegExp(`\\b${good}\\b`).test(sg.t));
      if (si >= 0) { rethink = { si, at: segs[si].t.search(new RegExp(`\\b${good}\\b`)), wrong: bad }; break; }
    }
    const cur = el('span', 'caret');
    for (let si = 0; si < segs.length; si++) {
      const seg = segs[si], n = shell(seg, box, groups);
      const node = document.createTextNode(''); n.append(node, cur);
      let pos = 0;
      for (const chunk of seg.t.match(/\s*\S+/g) || []) {
        const start = pos + chunk.length - chunk.trimStart().length;
        if (rethink && rethink.si === si && start === rethink.at) {   // try the plain word, then think better of it
          node.data += chunk.slice(0, start - pos) + rethink.wrong;
          await wait(520);
          for (let k = 0; k < rethink.wrong.length; k++) { node.data = node.data.slice(0, -1); await wait(38); }
          await wait(160);
          node.data += chunk.trimStart();
        } else node.data += chunk;
        pos += chunk.length;
        await wait(16 + Math.random() * 34 + (/[.:!?]$/.test(chunk) ? 150 : 0));
      }
      cur.remove();
      finish(n, seg, found);                       // the line settles: names link, numbers light up
      await wait(seg.k === 'pair' ? 60 : 180);
    }
    await wait(200);
    Dossier.add(found, a);
    const total = render(a, blocks.filter(b => b.t === 'links'), live);
    await nextQuestion(a, blocks, found);
    return total;
  }

  function render(container, blocks, animate) {
    let d = 0;
    const reveal = (n, gap) => { n.classList.add('reveal'); n.style.setProperty('--d', d + 'ms'); d += gap; };
    for (const b of blocks) {
      let n;
      if (b.t === 'lead') { n = el('p', 'lead'); n.innerHTML = b.html; d = wrapWords(n, d, 32); d += 80; }
      else if (b.t === 'text') { n = el('p', 'text'); n.innerHTML = b.html; d = wrapWords(n, d, 10); }
      else if (b.t === 'bullets') {
        n = el('ul', 'bullets');
        b.items.forEach(h => { const li = el('li'); li.innerHTML = h; d = wrapWords(li, d, 6); n.appendChild(li); });
      } else if (b.t === 'rows') {
        n = el('div', 'rows');
        b.rows.forEach(r => {
          const row = el(r.q ? 'button' : 'div', 'row');
          row.innerHTML = `<span class="t">${r.title}</span><span class="m">${r.meta}</span>`;
          if (r.q) row.addEventListener('click', e => { e.stopPropagation(); typeAndAsk(r.q); });
          reveal(row, 70); n.appendChild(row);
        });
      } else if (b.t === 'scene') {
        n = el('div', `scene ${b.frame}`); reveal(n, 140);
        const c = el('canvas'); n.appendChild(c);
        n._scene = { canvas: c, ctx: c.getContext('2d'), name: b.name, t: 1.2, visible: false };
      } else if (b.t === 'links') {
        n = el('div', 'links'); reveal(n, 90);
        b.links.forEach(l => {
          const a = l.copy ? el('button') : el('a');
          a.textContent = l.label;
          if (l.copy) a.addEventListener('click', e => { e.stopPropagation(); copy(l.copy); });
          else { a.href = l.href; a.target = '_blank'; a.rel = 'noopener'; }
          if (l.href === 'resume.pdf') a.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); openCV(a); });
          n.appendChild(a);
        });
      } else if (b.t === 'follow') {
        if (!b.items.length) continue;
        n = el('div', 'follow'); reveal(n, 0);
        b.items.forEach(f => { const x = el('button'); x.textContent = f.label; x.addEventListener('click', e => { e.stopPropagation(); typeAndAsk(f.q); }); n.appendChild(x); });
      }
      if (n) container.appendChild(n);
      if (n && n._scene) mountScene(n);
    }
    if (!animate) container.classList.add('static');
    return animate ? d + 450 : 0;
  }

  function mountScene(n) {
    const s = n._scene;
    requestAnimationFrame(() => {
      const r = s.canvas.getBoundingClientRect();
      s.w = r.width; s.h = r.height;
      s.canvas.width = Math.round(r.width * DPR); s.canvas.height = Math.round(r.height * DPR);
      draw(s, 0);
      scenes.add(s); io.observe(n);
    });
  }
  function draw(s, dt) {
    const f = window.SCENES[s.name]; if (!f || !s.w) return;
    s.t += dt;
    s.ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    f(s.ctx, s.w, s.h, s.t);
  }
  let last = performance.now();
  (function loop(now) {
    const dt = Math.min((now - last) / 1000, .05); last = now;
    scenes.forEach(s => s.visible && draw(s, dt));
    requestAnimationFrame(loop);
  })(last);

  // ---------- scrolling ----------
  let scrollAnim = 0;
  function scrollToY(y, dur = 850) {
    cancelAnimationFrame(scrollAnim);
    y = Math.max(0, Math.min(y, document.documentElement.scrollHeight - innerHeight));
    const from = scrollY, dy = y - from, t0 = performance.now();
    if (reduce || Math.abs(dy) < 2) { scrollTo(0, y); return; }
    const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    const step = now => { const t = Math.min(1, (now - t0) / dur); scrollTo(0, from + dy * ease(t)); if (t < 1) scrollAnim = requestAnimationFrame(step); };
    scrollAnim = requestAnimationFrame(step);
  }
  addEventListener('wheel', () => cancelAnimationFrame(scrollAnim), { passive: true });
  addEventListener('touchstart', () => cancelAnimationFrame(scrollAnim), { passive: true });

  // ---------- the model ----------
  // The Worker streams newline-delimited JSON. Anything that goes wrong returns
  // null, and the caller falls back to the in-browser engine.
  const API = ($('meta[name="ask-api"]') || {}).content || '';

  async function askModel(q, history, onText) {
    if (!API) return null;
    const ctrl = new AbortController();
    let timer = setTimeout(() => ctrl.abort(), 15000);   // nothing back in 15 s: give up
    let text = '';
    try {
      const res = await fetch(API, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ q, history }), signal: ctrl.signal,
      });
      if (!res.ok || !res.body) return null;
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buf = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += value;
        let i;
        while ((i = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, i); buf = buf.slice(i + 1);
          let m; try { m = JSON.parse(line); } catch { continue; }
          if (typeof m.t === 'string') {
            if (!text) { clearTimeout(timer); timer = setTimeout(() => ctrl.abort(), 45000); }
            text += m.t; onText(text, false);
          } else if (m.reset) { text = ''; onText(text, false); }
          else if (m.error) return null;
          else if (m.done) return text.trim() ? text : null;
        }
      }
      return null;
    } catch { return null; }
    finally { clearTimeout(timer); }
  }

  // text → lead / paragraphs / bullets, with **bold**
  function inline(src) {
    const parts = src.split('**');
    if (parts.length % 2 === 0) parts[parts.length - 2] += parts.pop();   // unclosed marker mid-stream
    return parts.map((p, i) => (i % 2 ? `<b>${esc(p)}</b>` : esc(p))).join('');
  }
  const esc = t => t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function modelHTML(text) {
    const paras = text.replace(/\r/g, '').trim().split(/\n{2,}/);
    return paras.map((para, i) => {
      const lines = para.split('\n').filter(l => l.trim());
      if (lines.length && lines.every(l => /^\s*[-•*]\s+/.test(l))) {
        return '<ul class="bullets">' + lines.map(l => `<li>${inline(l.replace(/^\s*[-•*]\s+/, ''))}</li>`).join('') + '</ul>';
      }
      return `<p class="${i === 0 ? 'lead' : 'text'}">${inline(lines.join(' '))}</p>`;
    }).join('');
  }
  // Repaint the whole answer each time, but only words that weren't on screen
  // before get the arrive animation. A trailing half-word waits for the next chunk.
  function paint(box, text, final, animate = true) {
    let shown = box._shown || 0;
    const visible = final ? text : text.replace(/\S+$/, '');
    box.innerHTML = modelHTML(visible);
    let n = 0;
    const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
    const nodes = []; while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(t => {
      const frag = document.createDocumentFragment();
      t.textContent.split(/(\s+)/).forEach(part => {
        if (!part) return;
        if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
        const w = el('span', 'w');
        w.textContent = part;
        if (!animate || n < shown) w.classList.add('on');
        else w.style.setProperty('--d', Math.min((n - shown) * 22, 600) + 'ms');
        n++;
        frag.appendChild(w);
      });
      t.replaceWith(frag);
    });
    box._shown = n;
  }

  // ---------- asking ----------
  async function submit(raw) {
    const q = raw.replace(/\s+/g, ' ').trim();
    if (!q || S.busy || !S.prompt) return;
    S.busy = true; S.recall = -1;
    input.value = '';
    hideHint();

    const p = S.prompt; S.prompt = null;
    const first = p.querySelector('.txt').getBoundingClientRect();
    const firstColor = getComputedStyle(p.querySelector('.chars')).color;

    thread.querySelectorAll('.turn').forEach(t => t.classList.add('old'));
    const turn = el('section', 'turn');
    turn.innerHTML = '<p class="q"><span class="qt"></span></p><div class="a"></div>';
    const qt = turn.querySelector('.qt'); qt.textContent = q;
    p.replaceWith(turn);
    if (body.classList.contains('empty')) body.classList.remove('empty');
    showClear(true);
    $('.welcome')?.remove();

    // the typed line settles into the question label
    const lastR = qt.getBoundingClientRect();
    if (!reduce) qt.animate([
      { transform: `translate(${first.left - lastR.left}px, ${first.top - lastR.top}px) scale(${first.height / lastR.height})`, color: '#181818' },
      { transform: 'none', color: firstColor && '#86868b' },
    ], { duration: 800, easing: EASE });
    scrollToY(turn.getBoundingClientRect().top + scrollY - innerHeight * .2, 900);

    const history = S.turns.filter(t => t.a).slice(-3).map(({ q, a }) => ({ q, a }));
    const rec = { q, ts: Date.now() };
    S.turns.push(rec); save();

    // a beat of "thinking" while the model (or the local engine) works
    const a = turn.querySelector('.a');
    const think = el('p', 'lead'); think.innerHTML = '<i class="caret think"></i>';
    a.appendChild(think);
    const beat = wait(reduce ? 0 : 520 + Math.random() * 260);

    const local = window.Engine.ask(q);
    let live = null, frame = 0, latest = '';
    const answer = await askModel(q, history, text => {
      latest = text;
      if (!live) { think.remove(); live = el('div', 'ai'); a.prepend(live); }
      if (!frame) frame = requestAnimationFrame(() => { frame = 0; paint(live, latest, false); });
    });
    cancelAnimationFrame(frame);
    await beat;
    think.remove();

    let total;
    if (answer) {
      if (!live) { live = el('div', 'ai'); a.prepend(live); }
      paint(live, answer, true);
      rec.a = answer; save();
      // the model writes the words; the page still adds the visual, links and next steps
      total = render(a, local.filter(b => b.t === 'scene' || b.t === 'links' || b.t === 'follow'), true);
    } else {
      live?.remove();
      total = await typeOut(a, local, true);
    }
    await wait(reduce ? 0 : Math.min(total, 2600));

    newPrompt();
    S.busy = false;
    focusInput();
    // bring the new prompt up, but never past the top of the answer just given
    const r = S.prompt.getBoundingClientRect();
    if (r.bottom > innerHeight * .9) {
      const cap = turn.getBoundingClientRect().top + scrollY - innerHeight * .14;
      scrollToY(Math.min(scrollY + r.bottom - innerHeight * .72, cap), 1000);
    }
  }

  thread.addEventListener('click', e => {
    const t = e.target.closest('.ent, .ask-q, .ask-alt button'); if (!t) return;
    e.stopPropagation(); typeAndAsk(t.dataset.q);
  });

  let typing = false;
  async function typeAndAsk(q) {
    if (S.busy || typing || !S.prompt) return;
    typing = true;
    focusInput();
    input.value = ''; renderTyped('');
    for (const ch of q) {
      input.value += ch; renderTyped(input.value);
      await wait(reduce ? 0 : 34 + Math.random() * 38);
    }
    await wait(reduce ? 0 : 260);
    typing = false;
    submit(input.value);
  }

  // ---------- input ----------
  function focusInput() { if (body.classList.contains('cv-open') || body.classList.contains('dz-open')) return; if (document.activeElement !== input) input.focus({ preventScroll: true }); }
  input.addEventListener('input', () => {
    const v = input.value.replace(/\n/g, '');
    if (v !== input.value) input.value = v;
    if (!S.busy) renderTyped(v);
  });
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); if (!typing) submit(input.value); return; }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Home' || e.key === 'End') { e.preventDefault(); return; }
    if (e.key === 'Escape') { input.value = ''; renderTyped(''); return; }
    if (e.key === 'ArrowUp' && !input.value && S.turns.length && !S.busy) {
      e.preventDefault();
      S.recall = S.recall < 0 ? S.turns.length - 1 : Math.max(0, S.recall - 1);
      input.value = S.turns[S.recall].q; renderTyped(input.value);
    }
  });
  // typing anywhere goes to the prompt
  addEventListener('keydown', e => {
    if (body.classList.contains('cv-open') && e.key === 'Escape' && !cv.contains(document.activeElement)) { closeCV(); return; }
    if (body.classList.contains('cv-open') || document.activeElement === input || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key.length === 1 || e.key === 'Backspace') focusInput();
  });
  addEventListener('click', e => {
    if (e.target.closest('a, button')) return;
    if (getSelection().toString()) return;
    focusInput();
  });
  // pointer clicks blur the textarea on mobile; put the caret back when the tab regains focus
  addEventListener('focus', () => setTimeout(focusInput, 0));

  async function copy(text) {
    try { await navigator.clipboard.writeText(text); say(`Copied ${text}`); }
    catch { location.href = 'mailto:' + text; }
  }
  function say(msg) { toast.textContent = msg; toast.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => toast.classList.remove('on'), 1800); }

  clearBtn.addEventListener('click', async () => {
    try { localStorage.removeItem(KEY); } catch {}
    S.turns = [];
    thread.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, easing: 'ease' });
    await wait(280);
    scenes.clear();
    thread.innerHTML = '';
    showClear(false);
    body.classList.add('empty');
    scrollTo(0, 0);
    newPrompt(); showHint();
    thread.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, easing: 'ease' });
    focusInput();
  });

  // ---------- header + jump ----------
  function showClear(on) { clearBtn.classList.toggle('on', on); clearBtn.tabIndex = on ? 0 : -1; }

  const jump = $('#jump');
  let jumpQueued = false;
  function updateJump() {
    jumpQueued = false;
    const p = S.prompt;
    const on = !body.classList.contains('empty') && !!p && p.getBoundingClientRect().top > innerHeight - 40;
    jump.classList.toggle('on', on); jump.tabIndex = on ? 0 : -1;
  }
  const queueJump = () => { if (!jumpQueued) { jumpQueued = true; requestAnimationFrame(updateJump); } };
  addEventListener('scroll', queueJump, { passive: true });
  addEventListener('resize', queueJump);
  new ResizeObserver(queueJump).observe(thread);
  jump.addEventListener('click', e => {
    e.stopPropagation();
    const p = S.prompt;
    scrollToY(p ? scrollY + p.getBoundingClientRect().top - innerHeight * .6 : document.documentElement.scrollHeight, 900);
    focusInput();
  });

  $('.mark').addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); scrollToY(0, 900); });

  // ---------- résumé preview ----------
  const cv = $('#cv'), cvImg = $('#cv-img'), cvOpen = $('#cv-open'), cvShare = $('#cv-share');
  const CV_URL = 'resume.pdf', CV_NAME = 'Syon-Duke-Abraham-Resume.pdf';
  let cvFile = null, cvReturn = null, cvTimer = 0;
  const preloadCV = () => {
    if (!cvImg.src) cvImg.src = 'resume-1.webp';
    if (!cvFile && 'canShare' in navigator) fetch(CV_URL).then(r => r.blob())
      .then(b => { cvFile = new File([b], CV_NAME, { type: 'application/pdf' }); }).catch(() => {});
  };
  function openCV(from) {
    if (body.classList.contains('cv-open')) return;
    preloadCV();
    cvReturn = from || null;
    clearTimeout(cvTimer);
    cv.hidden = false;
    body.classList.add('cv-open');
    cv.querySelector('.cv-scroll').scrollTop = 0;
    input.blur();
    requestAnimationFrame(() => requestAnimationFrame(() => cv.classList.add('on')));
    $('#cv-dl').focus({ preventScroll: true });
  }
  function closeCV() {
    if (!body.classList.contains('cv-open')) return;
    cv.classList.remove('on');
    body.classList.remove('cv-open');
    cvTimer = setTimeout(() => { cv.hidden = true; }, reduce ? 0 : 400);
    focusInput();
  }
  async function shareCV() {
    const url = new URL(CV_URL, location.href).href;
    const title = 'Syon Duke Abraham — Résumé';
    try {
      if (cvFile && navigator.canShare && navigator.canShare({ files: [cvFile] })) { await navigator.share({ files: [cvFile], title }); return; }
      if (navigator.share) { await navigator.share({ title, url }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(url); say('Link copied'); }
    catch { say(url); }
  }
  cvOpen.addEventListener('pointerenter', preloadCV, { once: true });
  cvOpen.addEventListener('focus', preloadCV, { once: true });
  cvOpen.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); openCV(cvOpen); });
  $('#cv-close').addEventListener('click', e => { e.stopPropagation(); closeCV(); });
  cvShare.addEventListener('click', e => { e.stopPropagation(); shareCV(); });
  $('#cv-dl').addEventListener('click', e => { e.stopPropagation(); say('Downloading résumé'); });
  // clicking the frosted backdrop (not the page) closes it
  cv.addEventListener('click', e => { e.stopPropagation(); if (!e.target.closest('.cv-page, .cv-actions, .cv-name')) closeCV(); });
  cv.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); closeCV(); return; }
    if (e.key === 'Tab') {
      const f = [...cv.querySelectorAll('a, button')];
      const i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    }
  });

  // ---------- the dossier: everything a visitor has uncovered, saved as they go ----------
  const Dossier = (() => {
    const KEY2 = 'syon-uncovered-v1';
    let got;
    try { got = new Set(JSON.parse(localStorage.getItem(KEY2)) || []); } catch { got = new Set(); }
    const K = window.KB;
    const skills = [...new Map([...ENT.values()].filter(e => e.kind === 'skill').map(e => [e.id, e])).values()];
    const GROUPS = [
      { title: 'Internships', items: K.experience.map(e => ({ id: 'exp:' + e.id, name: e.company, sub: `${e.role.replace('Machine Learning', 'ML')}, ${undash(e.date)}`, q: e.company.toLowerCase() })) },
      { title: 'Projects', items: K.projects.map(p => ({ id: 'proj:' + p.id, name: p.name, sub: undash(p.one), q: p.name.toLowerCase() })) },
      { title: 'Education', items: K.education.map(e => ({ id: 'edu:' + e.id, name: e.short, sub: undash(e.what), q: 'education' })) },
      { title: 'Skills', chips: true, items: skills.map(e => ({ id: e.id, name: e.name, q: e.q })) },
    ];
    const ALL = GROUPS.flatMap(g => g.items), IDS = new Set(ALL.map(i => i.id)), TOTAL = ALL.length;
    const count = () => ALL.filter(i => got.has(i.id)).length;
    const persist = () => { try { localStorage.setItem(KEY2, JSON.stringify([...got])); } catch {} };

    // header counter
    const btn = el('button', 'dz-btn'); btn.type = 'button'; btn.title = 'Everything about Syon, with what you’ve uncovered so far';
    btn.innerHTML = '<i class="ring"></i><span class="dz-label">Full picture</span><span class="dz-of"></span>';
    $('.nav').prepend(btn);
    function paintCount(bump) {
      const n = count();
      btn.querySelector('.dz-of').textContent = `${n}/${TOTAL}`;
      btn.style.setProperty('--p', n / TOTAL);
      if (bump && !reduce) btn.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.08)' }, { transform: 'scale(1)' }], { duration: 420, easing: EASE });
    }
    paintCount(false);

    function add(found, answer) {
      const fresh = [...found].filter(id => IDS.has(id) && !got.has(id));
      if (!fresh.length) return;
      fresh.forEach(id => got.add(id)); persist(); paintCount(true);
      if (!answer) return;
      const names = fresh.map(id => ALL.find(i => i.id === id).name);
      const note = el('button', 'found'); note.type = 'button'; note.tabIndex = -1;
      note.innerHTML = `<i class="ring" style="--p:${count() / TOTAL}"></i><span><b>+${fresh.length} uncovered</b> ${esc(names.slice(0, 3).join(', '))}${names.length > 3 ? ` and ${names.length - 3} more` : ''}</span><span class="dz-of">${count()} of ${TOTAL}</span>`;
      note.addEventListener('click', e => { e.stopPropagation(); open(); });
      answer.appendChild(note);
    }

    // ---------- the full picture: one calm page, with whatever's still hidden blurred in place ----------
    const fp = el('div', 'fp'); fp.hidden = true;
    fp.setAttribute('role', 'dialog'); fp.setAttribute('aria-modal', 'true'); fp.setAttribute('aria-label', 'The full picture');
    document.body.appendChild(fp);
    const has = id => got.has(id);
    const span = (id, name, q, cls = 'u') => has(id)
      ? `<button type="button" class="${cls}" data-q="${esc(q)}">${esc(name)}</button>`
      : `<span class="rd" data-id="${esc(id)}" data-q="${esc(q)}" data-cls="${cls}" aria-label="Hidden until you ask">${esc(name)}</span>`;
    const hid = (id, html) => has(id) ? html : `<span class="rd" data-id="${esc(id)}">${html}</span>`;
    const MARKS = { flyrank: '<i class="mono-mark rank"><b></b><b></b><b></b></i>', accesco: '<i class="mono-mark wave"><b></b><b></b><b></b><b></b></i>' };

    function build() {
      const n = count(), done = n === TOTAL;
      const exp = K.experience, proj = K.projects, edu = K.education, christ = edu[0];
      fp.innerHTML = `<div class="fp-page">
        <header class="fp-top">
          <div class="fp-who"><span>${esc(K.person.name)}</span><span class="dim">AI Engineer</span></div>
          <div class="fp-acts">
            <span class="fp-count"><i class="ring" style="--p:${n / TOTAL}"></i><b>${n}</b> of ${TOTAL} uncovered</span>
            <button type="button" class="fp-close">Back to asking</button>
          </div>
        </header>

        <section class="fp-col fp-st fp-in">
          <p>Syon is an AI engineer who builds systems that show their work. He studies at ${span('edu:christ', christ.short, 'education')} in Bangalore, and has shipped models at ${exp.map(e => span('exp:' + e.id, e.company, e.company.toLowerCase())).join(' and ')}.</p>
        </section>

        <section class="fp-col fp-in">
          <h2 class="fp-label">Experience</h2>
          <div class="fp-companies">${exp.map(e => {
            const id = 'exp:' + e.id, open = has(id);
            return `<${open ? 'button type="button"' : 'div'} class="fp-co${open ? '' : ' locked'}" data-q="${esc(e.company.toLowerCase())}">
              <span class="fp-tile">${hid(id, `<span class="mono">${e.company[0]}</span>`)}${MARKS[e.id] || ''}</span>
              <span class="c-name">${hid(id, esc(e.company))}</span>
              <span class="c-sub">${hid(id, `${esc(e.role.replace('Machine Learning', 'ML'))}, ${esc(undash(e.date))}`)}</span>
              ${e.metric ? `<span class="c-metric">${hid(id, `<b>${esc(undash(e.metric.v))}</b> ${esc(e.metric.l)}`)}</span>` : ''}
            </${open ? 'button' : 'div'}>`;
          }).join('')}</div>
        </section>

        <section class="fp-col fp-st fp-in">
          <p>Alongside, he builds his own: ${proj.map((p, i) => (i === proj.length - 1 ? 'and ' : '') + span('proj:' + p.id, p.name, p.name.toLowerCase())).join(', ')}.</p>
        </section>

        <section class="fp-col fp-in">
          <h2 class="fp-label">Projects<span>the number each one moved</span></h2>
          <div class="fp-rows">${proj.map(p => {
            const id = 'proj:' + p.id, open = has(id);
            return `<${open ? 'button type="button"' : 'div'} class="fp-row${open ? '' : ' locked'}" data-q="${esc(p.name.toLowerCase())}">
              <span class="r-name">${hid(id, esc(p.name))}<span class="r-when">${hid(id, esc(p.date))}</span></span>
              <span class="r-one">${hid(id, esc(undash(p.one)))}</span>
              <span class="r-num">${p.metric ? hid(id, `<b>${esc(undash(p.metric.v))}</b><small>${esc(p.metric.l)}</small>`) : ''}</span>
            </${open ? 'button' : 'div'}>`;
          }).join('')}</div>
        </section>

        <section class="fp-col fp-in">
          <h2 class="fp-label">Works in</h2>
          <p class="fp-skills">${skills.map(e => span(e.id, e.name, e.q, 'u sk')).join('<span class="sep">, </span>')}</p>
        </section>

        <section class="fp-col fp-in">
          <h2 class="fp-label">Education</h2>
          ${edu.map(e => `<div class="fp-edu${has('edu:' + e.id) ? '' : ' locked'}"><span class="e-name">${hid('edu:' + e.id, esc(e.short))}</span><span class="e-meta">${hid('edu:' + e.id, esc(e.what))}</span><span class="e-year">${hid('edu:' + e.id, esc(undash(e.date)))}</span></div>`).join('')}
        </section>

        <section class="fp-col fp-end fp-in">
          ${done
            ? `<p class="fp-done">That’s everything. Click any of it to ask about it.</p>`
            : `<p class="fp-done">${TOTAL - n} things still hidden. Keep asking, or</p><button type="button" class="fp-all">Uncover everything</button>`}
          <p class="fp-links"><a href="mailto:${esc(K.person.email)}">Email</a><a href="${esc(K.person.links.linkedin)}" target="_blank" rel="noopener">LinkedIn</a><a href="${esc(K.person.links.github)}" target="_blank" rel="noopener">GitHub</a><a href="resume.pdf" target="_blank" rel="noopener">Résumé</a></p>
        </section>
      </div>`;
    }

    fp.addEventListener('click', e => {
      e.stopPropagation();
      if (e.target.closest('.fp-close')) return close();
      if (e.target.closest('.fp-all')) return revealAll();
      if (e.target.closest('a')) return;
      const t = e.target.closest('[data-q]:not(.locked):not(.rd)');
      if (t && !t.closest('.locked') && !e.target.closest('.rd')) { close(); setTimeout(() => typeAndAsk(t.dataset.q), 460); return; }
      const lock = e.target.closest('.locked, .rd');
      if (lock && !reduce) lock.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-3px)' }, { transform: 'translateX(3px)' }, { transform: 'translateX(0)' }], { duration: 260 });
    });
    addEventListener('keydown', e => { if (e.key === 'Escape' && !fp.hidden) close(); });

    function open() {
      build();
      fp.hidden = false; body.classList.add('dz-open');
      fp.scrollTop = 0;
      requestAnimationFrame(() => requestAnimationFrame(() => fp.classList.add('on')));
      fp.tabIndex = -1; fp.focus({ preventScroll: true });
    }
    function close() {
      fp.classList.remove('on'); body.classList.remove('dz-open');
      setTimeout(() => { fp.hidden = true; focusInput(); }, reduce ? 0 : 420);
    }
    btn.addEventListener('click', e => { e.stopPropagation(); open(); });

    // ---------- uncover everything: each hidden piece comes into focus as attention sweeps across it ----------
    function settle(r) {                       // once clear, the piece becomes ordinary page again
      if (r.dataset.q && r.dataset.cls) {
        const b2 = el('button', r.dataset.cls); b2.type = 'button'; b2.dataset.q = r.dataset.q; b2.textContent = r.textContent;
        r.replaceWith(b2);
      } else r.replaceWith(...r.childNodes);
    }
    function focusIn(r) {
      if (r._done) return; r._done = true;
      if (reduce) { settle(r); return; }
      r.classList.add('clear', 'scan');
      const box = r.closest('.locked');
      if (box && !box._opened) { box._opened = true; setTimeout(() => box.classList.remove('locked'), 260); }
      setTimeout(() => settle(r), 1100);
    }
    function countUp(node, from, to, dur) {
      if (reduce || !node) { if (node) node.textContent = to; return; }
      const t0 = performance.now();
      (function f(now) {
        const k = Math.min(1, (now - t0) / dur), e2 = 1 - Math.pow(1 - k, 3);
        node.textContent = Math.round(from + (to - from) * e2);
        if (k < 1) requestAnimationFrame(f);
      })(t0);
    }
    async function revealAll() {
      const allBtn = fp.querySelector('.fp-all'), note = fp.querySelector('.fp-done');
      if (allBtn) allBtn.disabled = true;
      const from = count();
      const hidden = [...fp.querySelectorAll('.rd')];
      const vh = fp.clientHeight, inView = [];
      let pending = [];
      hidden.forEach(r => {
        const b2 = r.getBoundingClientRect();
        if (b2.bottom <= 0) { r._done = true; r.closest('.locked')?.classList.remove('locked'); settle(r); }   // already scrolled past
        else if (b2.top < vh * .95) inView.push(r);
        else pending.push(r);
      });
      // what's on screen clears in reading order
      inView.forEach((r, i) => setTimeout(() => focusIn(r), reduce ? 0 : 120 + i * 55));
      // the rest clears as you reach it; anything jumped past clears too
      let ticking = false;
      const onScroll = () => {
        if (ticking) return; ticking = true;
        requestAnimationFrame(() => {
          ticking = false;
          const lim = fp.clientHeight * .95, now = [];
          pending = pending.filter(r => { if (r.getBoundingClientRect().top < lim) { now.push(r); return false; } return true; });
          now.forEach((r, i) => setTimeout(() => focusIn(r), reduce ? 0 : Math.min(i, 12) * 45));
          if (!pending.length) fp.removeEventListener('scroll', onScroll);
        });
      };
      if (pending.length) fp.addEventListener('scroll', onScroll, { passive: true });

      ALL.forEach(i => got.add(i.id)); persist();
      const dur = reduce ? 0 : 900 + inView.length * 55;
      countUp(fp.querySelector('.fp-count b'), from, TOTAL, dur);
      fp.querySelector('.fp-count .ring')?.style.setProperty('--p', 1);
      setTimeout(() => paintCount(true), dur);

      if (allBtn) { allBtn.classList.add('going'); setTimeout(() => allBtn.remove(), reduce ? 0 : 500); }
      if (note) {
        note.classList.add('swap');
        setTimeout(() => { note.textContent = 'That’s everything. Click any of it to ask about it.'; note.classList.remove('swap'); }, reduce ? 0 : 320);
      }
    }
    return { add, open, has: id => got.has(id) };
  })();

  // ---------- start ----------
  function start() {
    const saved = load();
    if (saved && saved.turns && saved.turns.length) {
      S.turns = saved.turns;
      body.classList.remove('empty');
      showClear(true);
      S.turns.forEach(t => {
        const turn = el('section', 'turn old');
        turn.innerHTML = '<p class="q"><span class="qt"></span></p><div class="a"></div>';
        turn.querySelector('.qt').textContent = t.q;
        thread.appendChild(turn);
        const box = turn.querySelector('.a'), local = window.Engine.ask(t.q);
        if (t.a) {
          const ai = el('div', 'ai'); box.appendChild(ai); paint(ai, t.a, true, false);
          render(box, local.filter(b => b.t === 'scene' || b.t === 'links' || b.t === 'follow'), false);
        } else typeOut(box, local, false);
      });
      const w = el('p', 'welcome');
      w.textContent = `Welcome back. ${S.turns.length === 1 ? 'Your last question is' : `Your last ${S.turns.length} questions are`} above.`;
      thread.appendChild(w);
      newPrompt();
      requestAnimationFrame(() => {
        const r = S.prompt.getBoundingClientRect();
        scrollTo(0, scrollY + r.top - innerHeight * .55);
      });
    } else {
      newPrompt();
      showHint();
    }
    focusInput();
  }
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(start);
})();
