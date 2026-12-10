// Live project scenes, drawn in code. Exposes window.SCENES[name](ctx, w, h, t).
(() => {
  const FONT = '"Geist", "Inter", Helvetica, sans-serif';
  const HL = '#e0ff4f', BLACK = '#131718', GREY = '#63635e';
  function rrect(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); }
  const rng = (s) => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const ease = (t) => 1 - Math.pow(1 - clamp01(t), 3);
  const SCENES = {
    /* Within — four retrievers race, hybrid wins, answer cites chunks */
    within: (() => {
      const queries = ['what changed in the Q3 vendor contract?', 'which tickets mention the refund bug?', 'summarise last week’s design review'];
      const retr = ['metadata', 'full-text · tsvector', 'pgvector · HNSW', 'hybrid · RRF'];
      const R = rng(7); const scores = retr.map(() => [0, 1, 2].map(() => 0.35 + R() * 0.55));
      scores[3] = [0.94, 0.86, 0.71];
      return (c, w, h, t) => {
        const L = 7.5, k = (t % L) / L * L, q = queries[Math.floor(t / L) % queries.length];
        const u = w / 100;
        c.fillStyle = '#efefec'; c.fillRect(0, 0, w, h);
        c.save(); c.shadowColor = 'rgba(0,0,0,.10)'; c.shadowBlur = u * 3; c.shadowOffsetY = u * .8;
        c.fillStyle = '#fff'; rrect(c, u * 6, u * 5, w - u * 12, h - u * 10, u * 1.6); c.fill(); c.restore();
        const x0 = u * 10, fs = u * 2.1;
        // query bar
        c.fillStyle = '#f5f5f3'; rrect(c, x0, u * 9, w - u * 20, u * 6, u * 3); c.fill();
        const typed = q.slice(0, Math.floor(clamp01(k / 1.6) * q.length));
        c.font = `450 ${fs}px ${FONT}`; c.fillStyle = BLACK; c.textBaseline = 'middle';
        c.fillText(typed, x0 + u * 2.4, u * 12);
        if (k < 1.9 && Math.floor(t * 2.4) % 2 === 0) { const tw = c.measureText(typed).width; c.fillRect(x0 + u * 2.4 + tw + 2, u * 10.6, Math.max(1, u * .2), u * 2.8); }
        // retrievers
        const colW = (w - u * 20 - u * 3 * 3) / 4;
        retr.forEach((name, i) => {
          const cx = x0 + i * (colW + u * 3), cy = u * 20, win = i === 3;
          c.font = `${win ? 500 : 400} ${fs * .78}px ${FONT}`; c.fillStyle = win ? BLACK : GREY; c.textBaseline = 'alphabetic';
          c.fillText(name, cx, cy);
          scores[i].forEach((s, j) => {
            const p = ease((k - 1.7 - i * .18 - j * .1) / .9);
            const y = cy + u * 2.2 + j * u * 5.2;
            c.fillStyle = '#f2f2f0'; rrect(c, cx, y, colW, u * 4, u * .8); c.fill();
            c.fillStyle = win ? (j < 2 && k > 3.2 ? HL : '#d9d9d5') : '#e6e6e2';
            rrect(c, cx, y, Math.max(u * .8, colW * s * p), u * 4, u * .8); c.fill();
            c.fillStyle = win ? BLACK : GREY; c.font = `400 ${fs * .7}px ${FONT}`;
            c.fillText(`[${j + 1 + i * 3}]  ${(s * p).toFixed(2)}`, cx + u * 1.2, y + u * 2.7);
          });
        });
        // answer
        const ay = u * 43;
        c.font = `450 ${fs * .8}px ${FONT}`; c.fillStyle = BLACK; c.fillText('Answer', x0, ay);
        const lines = [0.92, 0.84, 0.6];
        lines.forEach((lw, i) => {
          const p = ease((k - 3.6 - i * .35) / .7);
          const y = ay + u * 2.6 + i * u * 3.6, full = (w - u * 20) * lw;
          c.fillStyle = '#ecece9'; rrect(c, x0, y, full * p, u * 1.6, u * .8); c.fill();
          if (p > .98 && i < 2) {
            const chip = `[${i === 0 ? 10 : 11}]`; c.font = `500 ${fs * .7}px ${FONT}`;
            const cw = c.measureText(chip).width + u * 1.6;
            c.fillStyle = HL; rrect(c, x0 + full + u * 1, y - u * .5, cw, u * 2.6, u * 1.3); c.fill();
            c.fillStyle = BLACK; c.fillText(chip, x0 + full + u * 1.8, y + u * 1.4);
          }
        });
        const fade = clamp01((k - (L - .5)) / .5); if (fade) { c.fillStyle = `rgba(239,239,236,${fade})`; c.fillRect(0, 0, w, h); }
      };
    })(),

    /* Fay — units roam a city grid; incidents appear and get assigned */
    fay: (() => {
      const R = rng(42);
      const units = Array.from({ length: 40 }, () => ({ x: R(), y: R(), tx: R(), ty: R(), job: null }));
      const hospitals = Array.from({ length: 8 }, () => ({ x: .08 + R() * .84, y: .14 + R() * .76 }));
      const roads = [];
      for (let i = 0; i < 14; i++) roads.push({ a: R() * Math.PI, o: R() });
      const incidents = []; let nextInc = 0, last = 0, resolved = 0;
      return (c, w, h, t) => {
        const dt = Math.min(.05, t - last); last = t;
        c.fillStyle = '#0d1012'; c.fillRect(0, 0, w, h);
        // roads
        c.strokeStyle = '#1b2125'; c.lineWidth = Math.max(1, w * .0025);
        for (let i = 1; i < 12; i++) { c.beginPath(); c.moveTo(0, h * i / 12); c.lineTo(w, h * i / 12 + (i % 3 - 1) * h * .03); c.stroke(); }
        for (let i = 1; i < 18; i++) { c.beginPath(); c.moveTo(w * i / 18, 0); c.lineTo(w * i / 18 + (i % 4 - 1.5) * w * .02, h); c.stroke(); }
        c.strokeStyle = '#232b30'; c.lineWidth = Math.max(1.5, w * .004);
        [.22, .36].forEach((r) => { c.beginPath(); c.ellipse(w * .52, h * .5, w * r, h * r * 1.1, .2, 0, 7); c.stroke(); });
        // hospitals
        hospitals.forEach((p) => { const s = w * .009; c.fillStyle = '#e8eaeb'; c.fillRect(p.x * w - s, p.y * h - s * .3, s * 2, s * .6); c.fillRect(p.x * w - s * .3, p.y * h - s, s * .6, s * 2); });
        // spawn incidents
        if (t > nextInc && incidents.filter((i) => !i.done).length < 4) {
          const inc = { x: .1 + R() * .8, y: .15 + R() * .75, born: t, done: false, end: 0 };
          let best = null, bd = 9;
          units.forEach((u) => { if (u.job) return; const d = Math.hypot(u.x - inc.x, u.y - inc.y); if (d < bd) { bd = d; best = u; } });
          if (best) { best.job = inc; inc.unit = best; }
          incidents.push(inc); nextInc = t + 1.1 + R() * 1.2;
        }
        // units
        units.forEach((u) => {
          const tx = u.job ? u.job.x : u.tx, ty = u.job ? u.job.y : u.ty;
          const dx = tx - u.x, dy = ty - u.y, d = Math.hypot(dx, dy), sp = (u.job ? .16 : .025) * dt;
          if (d < .006) {
            if (u.job) { u.job.done = true; u.job.end = t; u.job = null; resolved++; }
            u.tx = R(); u.ty = R();
          } else { u.x += dx / d * Math.min(sp, d); u.y += dy / d * Math.min(sp, d); }
        });
        // assignment lines
        c.setLineDash([w * .006, w * .006]); c.lineWidth = Math.max(1, w * .002);
        units.forEach((u) => { if (!u.job) return; c.strokeStyle = 'rgba(224,255,79,.55)'; c.beginPath(); c.moveTo(u.x * w, u.y * h); c.lineTo(u.job.x * w, u.job.y * h); c.stroke(); });
        c.setLineDash([]);
        // incidents
        for (let i = incidents.length - 1; i >= 0; i--) {
          const inc = incidents[i], age = t - inc.born;
          const a = inc.done ? 1 - (t - inc.end) / .8 : 1;
          if (a <= 0) { incidents.splice(i, 1); continue; }
          const pr = (age % 1.2) / 1.2;
          c.strokeStyle = `rgba(255,92,72,${(1 - pr) * a})`; c.lineWidth = Math.max(1, w * .003);
          c.beginPath(); c.arc(inc.x * w, inc.y * h, w * (.008 + pr * .03), 0, 7); c.stroke();
          c.fillStyle = `rgba(255,92,72,${a})`; c.beginPath(); c.arc(inc.x * w, inc.y * h, w * .006, 0, 7); c.fill();
        }
        units.forEach((u) => { c.fillStyle = u.job ? HL : '#7f8f97'; c.beginPath(); c.arc(u.x * w, u.y * h, w * (u.job ? .0055 : .0042), 0, 7); c.fill(); });
        // HUD
        const fs = w * .02; c.font = `500 ${fs}px ${FONT}`; c.fillStyle = '#e8eaeb'; c.textBaseline = 'top';
        c.fillText('Bengaluru · live', w * .04, h * .055);
        c.font = `400 ${fs * .85}px ${FONT}`; c.fillStyle = '#7f8f97';
        c.fillText(`40 units · 8 hospitals · ${resolved} resolved`, w * .04, h * .055 + fs * 1.4);
      };
    })(),

    /* Mark — rows flow from a spreadsheet into an ERP form, then verify */
    mark: (() => {
      const R = rng(3);
      const rows = Array.from({ length: 7 }, (_, i) => ({ reg: `2541${String(10 + i * 7)}`, m: 12 + Math.floor(R() * 38) }));
      return (c, w, h, t) => {
        const L = 8, k = t % L, u = w / 100, fs = u * 1.9;
        c.fillStyle = '#efefec'; c.fillRect(0, 0, w, h);
        const panel = (x, title) => {
          c.save(); c.shadowColor = 'rgba(0,0,0,.10)'; c.shadowBlur = u * 3; c.shadowOffsetY = u * .8;
          c.fillStyle = '#fff'; rrect(c, x, u * 7, u * 40, h - u * 14, u * 1.4); c.fill(); c.restore();
          c.font = `500 ${fs}px ${FONT}`; c.fillStyle = BLACK; c.textBaseline = 'middle'; c.fillText(title, x + u * 2.5, u * 11);
        };
        const lx = u * 7, rx = u * 53, top = u * 15, rh = u * 4.6;
        panel(lx, 'marks.xlsx'); panel(rx, 'ESPro · Internal marks');
        const per = 0.75, startK = .6;
        rows.forEach((r, i) => {
          const y = top + i * rh, p = (k - startK - i * per);
          // spreadsheet
          c.fillStyle = p > 0 && p < per ? HL : (i % 2 ? '#fafaf8' : '#fff');
          c.fillRect(lx + u * 1.5, y, u * 37, rh - u * .5);
          c.font = `400 ${fs * .85}px ${FONT}`; c.fillStyle = GREY; c.fillText(r.reg, lx + u * 3, y + rh / 2);
          c.fillStyle = BLACK; c.fillText(String(r.m), lx + u * 31, y + rh / 2);
          // ERP row
          c.fillStyle = GREY; c.fillText(r.reg, rx + u * 3, y + rh / 2);
          c.strokeStyle = '#e2e2de'; c.lineWidth = 1; rrect(c, rx + u * 20, y + u * .6, u * 7, rh - u * 1.7, u * .6); c.stroke();
          if (p > per * .8) {
            c.fillStyle = BLACK; c.fillText(String(r.m), rx + u * 21.4, y + rh / 2);
            c.fillStyle = '#e7f6df'; rrect(c, rx + u * 29, y + u * .9, u * 8.5, rh - u * 2.3, u * 1.2); c.fill();
            c.fillStyle = '#2f7a32'; c.font = `500 ${fs * .7}px ${FONT}`; c.fillText('matched', rx + u * 30.2, y + rh / 2);
          }
          // flying chip
          if (p > 0 && p < per * .8) {
            const e = ease(p / (per * .8));
            const fx = lx + u * 30 + (rx + u * 20.5 - lx - u * 30) * e;
            const fy = y + rh / 2 - Math.sin(e * Math.PI) * u * 4;
            c.fillStyle = BLACK; rrect(c, fx, fy - u * 1.5, u * 5, u * 3, u * 1.5); c.fill();
            c.fillStyle = '#fff'; c.font = `500 ${fs * .8}px ${FONT}`; c.fillText(String(r.m), fx + u * 1.2, fy);
          }
        });
        const done = k - startK - rows.length * per;
        if (done > 0) {
          const a = ease(done / .5);
          c.globalAlpha = a; c.fillStyle = BLACK; rrect(c, rx + u * 2.5, h - u * 13.5, u * 19, u * 4, u * 2); c.fill();
          c.fillStyle = HL; c.font = `500 ${fs * .8}px ${FONT}`; c.fillText(`✓ read-back ${rows.length}/${rows.length}`, rx + u * 4, h - u * 11.5);
          c.globalAlpha = 1;
        }
        const fade = clamp01((k - (L - .4)) / .4); if (fade) { c.fillStyle = `rgba(239,239,236,${fade})`; c.fillRect(0, 0, w, h); }
      };
    })(),
  };

  window.SCENES = SCENES;
})();
