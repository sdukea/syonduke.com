(() => {
  'use strict';
  const DPR = Math.min(2, devicePixelRatio || 1);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Tabs + sidebar ---------- */
  const tabs = [...document.querySelectorAll('[role="tab"]')];
  const panels = { posts: document.getElementById('posts'), information: document.getElementById('information') };
  const navLinks = [...document.querySelectorAll('.side__nav a')];

  function show(tab, { nav = tab, scrollTo = null, push = true } = {}) {
    tabs.forEach((t) => { const on = t.dataset.tab === tab; t.classList.toggle('on', on); t.setAttribute('aria-selected', on); });
    Object.entries(panels).forEach(([k, p]) => { p.hidden = k !== tab; });
    navLinks.forEach((a) => a.classList.toggle('on', a.dataset.go === nav));
    if (scrollTo) document.getElementById(scrollTo).scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    if (push) history.replaceState(null, '', `#${nav === 'information' ? 'information' : nav}`);
    paintThumbs();
  }
  tabs.forEach((t) => t.addEventListener('click', () => show(t.dataset.tab)));
  navLinks.forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault();
    const go = a.dataset.go;
    if (go === 'posts') show('posts');
    else if (go === 'projects') show('information', { nav: 'projects', scrollTo: 'projects' });
    else { show('information'); scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' }); }
  }));
  // Arrow keys move between tabs
  document.querySelector('.tabs').addEventListener('keydown', (e) => {
    const i = tabs.indexOf(document.activeElement); if (i < 0) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const n = tabs[(i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length];
      n.focus(); show(n.dataset.tab);
    }
  });

  /* ---------- "···" menu ---------- */
  const moreBtn = document.querySelector('.more__btn');
  const menu = document.querySelector('.more__menu');
  const setMenu = (open) => { menu.hidden = !open; moreBtn.setAttribute('aria-expanded', open); };
  moreBtn.addEventListener('click', (e) => { e.stopPropagation(); setMenu(menu.hidden); });
  document.addEventListener('click', (e) => { if (!e.target.closest('.more')) setMenu(false); });
  menu.addEventListener('click', (e) => { if (e.target.closest('[role="menuitem"]')) setMenu(false); });

  /* ---------- Copy + toast ---------- */
  const toast = document.getElementById('toast');
  let toastT;
  function say(msg) { toast.textContent = msg; toast.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => toast.classList.remove('show'), 1600); }
  document.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(b.dataset.copy); say('Email copied'); }
    catch { say(b.dataset.copy); }
  }));

  /* ---------- Thumbnails: a still frame of each live scene ---------- */
  function draw(cv, scene, t) {
    const r = cv.getBoundingClientRect(); if (!r.width) return false;
    const w = Math.round(r.width * DPR), h = Math.round(r.height * DPR);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    window.SCENES[scene](cv.getContext('2d'), w, h, t);
    return true;
  }
  function paintThumbs() {
    document.querySelectorAll('.thumb').forEach((b) => {
      if (b.dataset.painted) return;
      if (draw(b.querySelector('canvas'), b.dataset.scene, +b.dataset.t)) b.dataset.painted = '1';
    });
  }

  /* ---------- Lightbox: the scene plays live ---------- */
  const lb = document.getElementById('lightbox');
  const lbCanvas = document.getElementById('lbCanvas');
  const lbCap = document.getElementById('lbCap');
  let raf = 0, lbScene = null, lbStart = 0, lbFrom = 0;
  function loop(now) {
    draw(lbCanvas, lbScene, reduced ? lbFrom : lbFrom + (now - lbStart) / 1000);
    raf = requestAnimationFrame(loop);
  }
  function openLb(btn) {
    lbScene = btn.dataset.scene; lbFrom = +btn.dataset.t; lbStart = performance.now();
    lbCap.textContent = btn.getAttribute('aria-label');
    lb.hidden = false; lb.classList.remove('closing');
    lbCanvas.animate([{ transform: 'scale(.96)', opacity: .6 }, { transform: 'none', opacity: 1 }], { duration: reduced ? 1 : 260, easing: 'cubic-bezier(.2,.7,.2,1)' });
    cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
  }
  function closeLb() {
    if (lb.hidden) return;
    lb.classList.add('closing');
    setTimeout(() => { lb.hidden = true; lb.classList.remove('closing'); cancelAnimationFrame(raf); }, reduced ? 1 : 180);
  }
  document.addEventListener('click', (e) => { const b = e.target.closest('.thumb'); if (b) openLb(b); });
  lb.addEventListener('click', closeLb);
  addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeLb(); setMenu(false); } });

  /* ---------- Start ---------- */
  const start = location.hash.slice(1);
  document.fonts.ready.then(() => {
    if (start === 'posts') show('posts', { push: false });
    else if (start === 'projects') show('information', { nav: 'projects', scrollTo: 'projects', push: false });
    else show('information', { push: false });
  });
  let rT; addEventListener('resize', () => { clearTimeout(rT); rT = setTimeout(() => { document.querySelectorAll('.thumb').forEach((b) => delete b.dataset.painted); paintThumbs(); }, 150); });
})();
