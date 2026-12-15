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
  hint.innerHTML = '<span class="hint-dot" aria-hidden="true"></span><span class="hint-txt">Ask about his</span>' +
    ['projects', 'experience', 'skills'].map(q => `<button type="button" data-q="${q}" tabindex="-1">${q[0].toUpperCase() + q.slice(1)}</button>`).join('');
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

    S.turns.push({ q, ts: Date.now() }); save();

    // a beat of "thinking"
    const a = turn.querySelector('.a');
    const think = el('p', 'lead'); think.innerHTML = '<i class="caret think"></i>';
    a.appendChild(think);
    await wait(reduce ? 0 : 520 + Math.random() * 260);
    think.remove();

    const blocks = window.Engine.ask(q);
    const total = render(a, blocks, true);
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
  function focusInput() { if (body.classList.contains('cv-open')) return; if (document.activeElement !== input) input.focus({ preventScroll: true }); }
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
        render(turn.querySelector('.a'), window.Engine.ask(t.q), false);
      });
      const w = el('p', 'welcome');
      w.textContent = `Welcome back — ${S.turns.length === 1 ? 'your last question is' : `your last ${S.turns.length} questions are`} above.`;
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
