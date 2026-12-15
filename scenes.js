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

  const MONO = 'ui-monospace, "SF Mono", Menlo, monospace';

  Object.assign(SCENES, {
    /* FlyRank — feature contract checks, model vs baseline, ranked reviewer shortlist */
    flyrank: (() => {
      const R = rng(11);
      const rows = Array.from({ length: 9 }, (_, i) => ({
        id: `/pages/${1000 + Math.floor(R() * 8999)}`,
        s: 0.97 - i * 0.047 - R() * 0.02,
        sig: Array.from({ length: 14 }, () => 0.2 + R() * 0.8),
      }));
      const checks = ['44 signals × 30K pages', 'leakage audit passed', 'client-holdout split'];
      return (c, w, h, t) => {
        const L = 9, k = t % L, u = w / 100, fs = u * 1.55;
        c.fillStyle = '#efefec'; c.fillRect(0, 0, w, h);
        c.save(); c.shadowColor = 'rgba(0,0,0,.10)'; c.shadowBlur = u * 3; c.shadowOffsetY = u * .8;
        c.fillStyle = '#fff'; rrect(c, u * 5, u * 4.5, w - u * 10, h - u * 9, u * 1.4); c.fill(); c.restore();
        c.textBaseline = 'middle';
        c.font = `500 ${fs * 1.3}px ${FONT}`; c.fillStyle = BLACK; c.fillText('Refresh shortlist', u * 9, u * 10);
        c.font = `400 ${fs * .9}px ${FONT}`; c.fillStyle = GREY; c.fillText('3,586 of 30,000 pages recommended · 12%', u * 9, u * 13.4);
        // ranked list
        const top = u * 18.5, rh = u * 3.55, lw = u * 54;
        rows.forEach((r, i) => {
          const p = ease((k - .5 - i * .12) / .8), y = top + i * rh;
          c.globalAlpha = p;
          if (i % 2 === 0) { c.fillStyle = '#fafaf8'; c.fillRect(u * 8, y, lw, rh); }
          c.font = `400 ${fs * .85}px ${FONT}`; c.fillStyle = GREY; c.fillText(String(i + 1).padStart(2, '0'), u * 9, y + rh / 2);
          c.fillStyle = BLACK; c.fillText(r.id, u * 12.5, y + rh / 2);
          r.sig.forEach((v, j) => { c.fillStyle = '#dcdcd8'; const bh = rh * .55 * v; c.fillRect(u * 25 + j * u * .9, y + rh / 2 + rh * .28 - bh, u * .55, bh); });
          const bw = u * 16 * r.s * ease((k - 1.6 - i * .1) / .9);
          c.fillStyle = '#f0f0ed'; rrect(c, u * 40, y + rh * .3, u * 16, rh * .4, rh * .2); c.fill();
          c.fillStyle = i < 3 && k > 3 ? HL : '#cfcfca'; rrect(c, u * 40, y + rh * .3, Math.max(1, bw), rh * .4, rh * .2); c.fill();
          c.fillStyle = BLACK; c.font = `400 ${fs * .8}px ${FONT}`; c.fillText((r.s * ease((k - 1.6 - i * .1) / .9)).toFixed(2), u * 57.5, y + rh / 2);
          c.globalAlpha = 1;
        });
        // right column: metric + data contract
        const rx = u * 67;
        c.font = `400 ${fs * .9}px ${FONT}`; c.fillStyle = GREY; c.fillText('Precision@50', rx, top + u * .5);
        const bars = [['rule-based', .24, '#d9d9d5'], ['model', .68, BLACK]];
        bars.forEach(([name, v, col], i) => {
          const y = top + u * 3.5 + i * u * 6.2, p = ease((k - 1 - i * .5) / 1.1);
          c.fillStyle = '#f0f0ed'; rrect(c, rx, y, u * 23, u * 2.6, u * 1.3); c.fill();
          c.fillStyle = col; rrect(c, rx, y, Math.max(u * 1, u * 23 * v * p), u * 2.6, u * 1.3); c.fill();
          c.fillStyle = GREY; c.font = `400 ${fs * .8}px ${FONT}`; c.fillText(name, rx, y + u * 4.3);
          c.fillStyle = BLACK; c.textAlign = 'right'; c.fillText((v * p).toFixed(2), rx + u * 23, y + u * 4.3); c.textAlign = 'left';
        });
        checks.forEach((txt, i) => {
          const y = top + u * 19 + i * u * 4.2, p = ease((k - 2.4 - i * .45) / .5);
          c.globalAlpha = .25 + .75 * p;
          c.fillStyle = p > .5 ? HL : '#ecece9'; c.beginPath(); c.arc(rx + u * 1.1, y, u * 1.1, 0, 7); c.fill();
          if (p > .5) { c.strokeStyle = BLACK; c.lineWidth = Math.max(1, u * .22); c.beginPath(); c.moveTo(rx + u * .6, y); c.lineTo(rx + u * 1, y + u * .45); c.lineTo(rx + u * 1.7, y - u * .45); c.stroke(); }
          c.fillStyle = BLACK; c.font = `400 ${fs * .85}px ${FONT}`; c.fillText(txt, rx + u * 3.2, y);
          c.globalAlpha = 1;
        });
        const fade = clamp01((k - (L - .5)) / .5); if (fade) { c.fillStyle = `rgba(239,239,236,${fade})`; c.fillRect(0, 0, w, h); }
      };
    })(),

    /* Accesco — MuRIL tokenises Hindi text and scores it (portrait / phone) */
    muril: (() => {
      const S = [
        { text: 'आज का मौसम बहुत अच्छा है', toks: ['▁आज', '▁का', '▁मौसम', '▁बहुत', '▁अच्छा', '▁है'], p: .06 },
        { text: null, toks: ['▁████', '##██', '▁███', '▁██████', '▁██', '##███'], p: .91 },
        { text: 'मैच शानदार था, सबने अच्छा खेला', toks: ['▁मैच', '▁शानदार', '▁था', ',', '▁सबने', '▁अच्छा', '▁खेला'], p: .09 },
      ];
      return (c, w, h, t) => {
        const L = 5.5, s = S[Math.floor(t / L) % S.length], k = t % L, u = w / 100, fs = u * 4.4;
        c.fillStyle = '#f6f6f4'; c.fillRect(0, 0, w, h);
        c.textBaseline = 'middle';
        c.font = `600 ${fs * 1.35}px ${FONT}`; c.fillStyle = BLACK; c.fillText('Safety check', u * 7, h * .1);
        c.font = `400 ${fs * .85}px ${FONT}`; c.fillStyle = GREY; c.fillText('MuRIL · 238M parameters', u * 7, h * .1 + fs * 1.6);
        // message card
        const cy = h * .2, ch = h * .13;
        c.save(); c.shadowColor = 'rgba(0,0,0,.08)'; c.shadowBlur = u * 4; c.shadowOffsetY = u;
        c.fillStyle = '#fff'; rrect(c, u * 6, cy, w - u * 12, ch, u * 4); c.fill(); c.restore();
        const typeP = clamp01(k / 1.4);
        if (s.text) {
          c.font = `400 ${fs * 1.05}px ${FONT}`; c.fillStyle = BLACK;
          c.fillText(s.text.slice(0, Math.ceil(s.text.length * typeP)), u * 11, cy + ch / 2);
        } else {
          let x = u * 11; [14, 9, 19, 7, 12].forEach((ww, i) => { if (typeP * 5 > i) { c.fillStyle = '#2a2d2e'; rrect(c, x, cy + ch / 2 - u * 1.8, u * ww, u * 3.6, u * 1); c.fill(); } x += u * (ww + 2.2); });
        }
        // tokens
        c.font = `400 ${fs * .8}px ${FONT}`; c.fillStyle = GREY; c.fillText('Tokens', u * 7, h * .38);
        let tx = u * 7, ty = h * .42;
        s.toks.forEach((tk, i) => {
          const p = ease((k - 1.5 - i * .1) / .4); if (p <= 0) return;
          c.font = `400 ${fs * .8}px ${FONT}`; const tw = c.measureText(tk).width + u * 4;
          if (tx + tw > w - u * 7) { tx = u * 7; ty += u * 8.5; }
          c.globalAlpha = p; c.fillStyle = '#e9e9e5'; rrect(c, tx, ty - u * 3, tw, u * 6, u * 3); c.fill();
          c.fillStyle = BLACK; c.fillText(tk, tx + u * 2, ty); c.globalAlpha = 1;
          tx += tw + u * 1.6;
        });
        // scores
        const ry = h * .62, labels = [['not hateful', 1 - s.p], ['hateful', s.p]];
        labels.forEach(([name, v], i) => {
          const y = ry + i * u * 13, p = ease((k - 2.6) / 1);
          c.font = `400 ${fs * .85}px ${FONT}`; c.fillStyle = BLACK; c.fillText(name, u * 7, y);
          c.textAlign = 'right'; c.fillText((v * p).toFixed(2), w - u * 7, y); c.textAlign = 'left';
          c.fillStyle = '#e9e9e5'; rrect(c, u * 7, y + u * 3.2, w - u * 14, u * 3.2, u * 1.6); c.fill();
          const win = v > .5;
          c.fillStyle = win ? (i === 1 ? BLACK : HL) : '#cfcfca'; rrect(c, u * 7, y + u * 3.2, Math.max(u * 2, (w - u * 14) * v * p), u * 3.2, u * 1.6); c.fill();
        });
        c.font = `400 ${fs * .8}px ${FONT}`; c.fillStyle = GREY;
        c.fillText('macro-F1 0.62 · +10 pts over baseline', u * 7, h * .9);
        const fade = clamp01((k - (L - .35)) / .35); if (fade) { c.fillStyle = `rgba(246,246,244,${fade})`; c.fillRect(0, 0, w, h); }
      };
    })(),

    /* Pillow — step-by-step trace of a LeetCode solution (portrait / phone) */
    pillow: (() => {
      const code = ['def two_sum(nums, target):', '    seen = {}', '    for i, n in enumerate(nums):', '        if target - n in seen:', '            return [seen[target-n], i]', '        seen[n] = i'];
      const steps = [
        { l: 0, v: { target: '9' } }, { l: 1, v: { target: '9', seen: '{}' }, ch: 'seen' },
        { l: 2, v: { target: '9', seen: '{}', i: '0', n: '2' }, ch: 'i' }, { l: 3, v: { target: '9', seen: '{}', i: '0', n: '2' } },
        { l: 5, v: { target: '9', seen: '{2: 0}', i: '0', n: '2' }, ch: 'seen' }, { l: 2, v: { target: '9', seen: '{2: 0}', i: '1', n: '7' }, ch: 'i' },
        { l: 3, v: { target: '9', seen: '{2: 0}', i: '1', n: '7' } }, { l: 4, v: { target: '9', seen: '{2: 0}', i: '1', n: '7', return: '[0, 1]' }, ch: 'return' },
      ];
      const nums = [2, 7, 11, 15];
      let ly = 0;
      return (c, w, h, t) => {
        const D = .85, L = steps.length * D + 1.2, k = t % L, si = Math.min(steps.length - 1, Math.floor(k / D)), st = steps[si];
        const u = w / 100, fs = u * 3.6;
        c.fillStyle = '#f6f6f4'; c.fillRect(0, 0, w, h);
        c.textBaseline = 'middle';
        c.font = `600 ${fs * 1.5}px ${FONT}`; c.fillStyle = BLACK; c.fillText('Two Sum', u * 7, h * .1);
        c.font = `400 ${fs}px ${FONT}`; c.fillStyle = GREY; c.fillText(`step ${si + 1} of ${steps.length}`, u * 7, h * .1 + fs * 1.9);
        // code card
        const cx = u * 5, cy = h * .17, cw = w - u * 10, lh = u * 6.4, ch = lh * code.length + u * 6;
        c.fillStyle = BLACK; rrect(c, cx, cy, cw, ch, u * 3.5); c.fill();
        const target = cy + u * 3 + st.l * lh; ly = ly ? ly + (target - ly) * .25 : target;
        c.fillStyle = 'rgba(224,255,79,.16)'; c.fillRect(cx, ly, cw, lh);
        c.fillStyle = HL; c.fillRect(cx, ly, u * .9, lh);
        c.font = `400 ${fs * .82}px ${MONO}`;
        code.forEach((ln, i) => { c.fillStyle = i === st.l ? '#fff' : '#8e9497'; c.fillText(ln, cx + u * 3.5, cy + u * 3 + i * lh + lh / 2); });
        // array with pointer
        const ay = cy + ch + u * 9, bw = u * 14;
        c.font = `500 ${fs}px ${FONT}`;
        nums.forEach((n, i) => {
          const x = u * 7 + i * (bw + u * 2.5), on = st.v.i === String(i);
          c.fillStyle = on ? HL : '#fff'; rrect(c, x, ay, bw, bw, u * 2.5); c.fill();
          c.strokeStyle = '#deded9'; c.lineWidth = 1; c.stroke();
          c.fillStyle = BLACK; c.textAlign = 'center'; c.fillText(String(n), x + bw / 2, ay + bw / 2);
          c.fillStyle = GREY; c.font = `400 ${fs * .75}px ${FONT}`; c.fillText(String(i), x + bw / 2, ay + bw + u * 4); c.font = `500 ${fs}px ${FONT}`;
          c.textAlign = 'left';
        });
        // variables
        const vy = ay + bw + u * 12;
        c.font = `400 ${fs * .85}px ${FONT}`; c.fillStyle = GREY; c.fillText('Variables', u * 7, vy);
        Object.entries(st.v).forEach(([name, val], i) => {
          const y = vy + u * 6 + i * u * 7.2, hot = st.ch === name && (k % D) < D * .9;
          c.fillStyle = hot ? HL : (i % 2 ? '#fafaf8' : '#fff'); rrect(c, u * 6, y - u * 3, w - u * 12, u * 6, u * 1.6); c.fill();
          c.font = `400 ${fs * .85}px ${MONO}`; c.fillStyle = GREY; c.fillText(name, u * 9, y);
          c.fillStyle = BLACK; c.textAlign = 'right'; c.fillText(val, w - u * 9, y); c.textAlign = 'left';
        });
        const fade = clamp01((k - (L - .35)) / .35); if (fade) { c.fillStyle = `rgba(246,246,244,${fade})`; c.fillRect(0, 0, w, h); }
      };
    })(),

    /* Traver — in-order traversal of a BST with a live call stack (portrait / phone) */
    traver: (() => {
      const N = { 8: [4, 12], 4: [2, 6], 12: [10, 14], 2: [], 6: [], 10: [], 14: [] };
      const pos = { 8: [.5, 0], 4: [.27, 1], 12: [.73, 1], 2: [.15, 2], 6: [.39, 2], 10: [.61, 2], 14: [.85, 2] };
      // build event list: enter / visit / leave
      const ev = []; const walk = (n, stack) => { const [l, r] = N[n]; const s = [...stack, n]; ev.push({ type: 'enter', n, s }); if (l) walk(l, s); ev.push({ type: 'visit', n, s }); if (r) walk(r, s); ev.push({ type: 'leave', n, s: stack }); };
      walk(8, []);
      return (c, w, h, t) => {
        const D = .32, L = ev.length * D + 1.4, k = t % L, ei = Math.min(ev.length - 1, Math.floor(k / D)), cur = ev[ei];
        const visited = ev.slice(0, ei + 1).filter(e => e.type === 'visit').map(e => e.n);
        const u = w / 100, fs = u * 3.8;
        c.fillStyle = '#f6f6f4'; c.fillRect(0, 0, w, h);
        c.textBaseline = 'middle';
        c.font = `600 ${fs * 1.45}px ${FONT}`; c.fillStyle = BLACK; c.fillText('In-order', u * 7, h * .1);
        c.font = `400 ${fs}px ${FONT}`; c.fillStyle = GREY; c.fillText('left · node · right', u * 7, h * .1 + fs * 1.8);
        const ty0 = h * .24, lv = h * .11, rr = u * 6;
        const P = n => [pos[n][0] * w, ty0 + pos[n][1] * lv];
        c.strokeStyle = '#d6d6d1'; c.lineWidth = Math.max(1, u * .5);
        Object.entries(N).forEach(([n, ch]) => ch.forEach(m => { const [x1, y1] = P(n), [x2, y2] = P(m); c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); }));
        Object.keys(N).forEach(n => {
          const [x, y] = P(n), v = visited.includes(+n), on = cur.n === +n;
          c.fillStyle = v ? HL : '#fff'; c.beginPath(); c.arc(x, y, rr, 0, 7); c.fill();
          c.strokeStyle = on ? BLACK : '#d6d6d1'; c.lineWidth = on ? u * .9 : 1; c.stroke();
          c.fillStyle = BLACK; c.font = `500 ${fs}px ${FONT}`; c.textAlign = 'center'; c.fillText(n, x, y); c.textAlign = 'left';
        });
        // output
        const oy = h * .62;
        c.font = `400 ${fs * .85}px ${FONT}`; c.fillStyle = GREY; c.fillText('Output', u * 7, oy);
        visited.forEach((n, i) => { const x = u * 7 + i * u * 12.2; c.fillStyle = BLACK; rrect(c, x, oy + u * 3.5, u * 10.5, u * 8, u * 2); c.fill(); c.fillStyle = '#fff'; c.font = `500 ${fs * .9}px ${FONT}`; c.textAlign = 'center'; c.fillText(n, x + u * 5.25, oy + u * 7.5); c.textAlign = 'left'; });
        // call stack
        const sy = h * .76;
        c.font = `400 ${fs * .85}px ${FONT}`; c.fillStyle = GREY; c.fillText('Call stack', u * 7, sy);
        cur.s.slice().reverse().forEach((n, i) => {
          const y = sy + u * 6 + i * u * 6.4;
          c.fillStyle = i === 0 ? '#fff' : '#efefec'; rrect(c, u * 6, y - u * 2.7, w - u * 12, u * 5.4, u * 1.5); c.fill();
          c.font = `400 ${fs * .85}px ${MONO}`; c.fillStyle = i === 0 ? BLACK : GREY; c.fillText(`inorder(${n})`, u * 9, y);
        });
        const fade = clamp01((k - (L - .35)) / .35); if (fade) { c.fillStyle = `rgba(246,246,244,${fade})`; c.fillRect(0, 0, w, h); }
      };
    })(),

    /* About plate — self-attention over a sentence, in black and white */
    attention: (() => {
      const toks = ['Syon', 'builds', 'AI', 'systems', 'that', 'show', 'their', 'work'];
      return (c, w, h, t) => {
        c.fillStyle = '#0e0f10'; c.fillRect(0, 0, w, h);
        const n = toks.length, pad = w * .2, cell = Math.min((w - pad - w * .05) / n, (h - h * .22 - h * .06) / n);
        const ox = pad, oy = h * .2;
        c.textBaseline = 'middle';
        c.font = `400 ${cell * .3}px ${FONT}`;
        for (let i = 0; i < n; i++) {
          // a soft, drifting attention row (softmax over smooth logits)
          const logits = toks.map((_, j) => -Math.abs(i - j) * .55 + Math.sin(t * .6 + i * 1.7 + j * .9) * 1.1 + (j === 2 ? .9 : 0) + (j === 7 && i > 4 ? 1.2 : 0));
          const m = Math.max(...logits), ex = logits.map(v => Math.exp(v - m)), sum = ex.reduce((a, b) => a + b, 0);
          ex.forEach((e, j) => {
            const a = e / sum, g = Math.round(28 + Math.pow(a, .6) * 227);
            c.fillStyle = `rgb(${g},${g},${g})`;
            c.fillRect(ox + j * cell + 1, oy + i * cell + 1, cell - 2, cell - 2);
          });
          c.fillStyle = '#8d9194'; c.textAlign = 'right'; c.fillText(toks[i], ox - cell * .3, oy + i * cell + cell / 2);
        }
        c.save(); c.textAlign = 'left';
        toks.forEach((tk, j) => { c.save(); c.translate(ox + j * cell + cell / 2, oy - cell * .3); c.rotate(-Math.PI / 4); c.fillStyle = '#8d9194'; c.fillText(tk, 0, 0); c.restore(); });
        c.restore();
      };
    })(),
  });

  window.SCENES = SCENES;
})();
