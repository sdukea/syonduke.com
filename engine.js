// The "AI" behind the prompt: a small retrieval engine that runs in the visitor's browser.
// analyze() understands the question (intents, entities, typos); ask() composes an answer
// as blocks from window.KB only. Swap ask() for a model endpoint later without touching the UI.
(() => {
  const KB = window.KB;

  // ---------- text ----------
  const fold = s => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[’‘]/g, "'");
  const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const TOKEN = /[\p{L}\p{N}][\p{L}\p{N}+#.'\-]*/gu;
  function tokens(text) {
    const out = [];
    for (const m of fold(text).matchAll(TOKEN)) {
      const w = m[0].replace(/'s$/, '').replace(/[.\-']+$/, '');
      if (w) out.push({ w, i: m.index, j: m.index + m[0].length });
    }
    return out;
  }
  function stem(w) {
    if (w.length <= 4) return w;
    if (w.endsWith('ies')) return w.slice(0, -3) + 'y';
    if (w.endsWith('ing') && w.length > 5) return w.slice(0, -3);
    if (w.endsWith('ed') && w.length > 5) return w.slice(0, -2);
    if (w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
    return w;
  }
  function lev(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i]; let best = i;
      for (let j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], prev[j - 2] + 1);
        best = Math.min(best, cur[j]);
      }
      if (best > max) return max + 1;
      prev = cur;
    }
    return prev[b.length];
  }

  const STOP = new Set(("a an the is are was were be been am me about tell show what whats what's of in on for to and or do does did can could " +
    "you your i my please give list any some all with at by from has have had it its this that which how much many more info information " +
    "something anything everything want see like would will just also really very there their them they get got let lets us we our kindly " +
    "so ok okay hmm um any every one ones into than then out up down over his him he her she syon syons duke abraham himself").split(' '));
  const PERSON = new Set(['syon', 'syons', 'he', 'his', 'him', 'himself', 'duke', 'abraham']);

  // ---------- lexicon ----------
  const CONCEPTS = {
    about: 'who yourself bio introduce intro summary overview background profile person',
    projects: 'project built build building made make portfolio side github repo repository app apps thing created create',
    experience: 'experience job internship intern interned worked work working career employment employer company role professional industry',
    skills: 'skill stack tech technology tool language framework know knows proficient expertise expert familiar',
    education: 'education study studying studied college university uni degree school student major course gpa cgpa grade academic',
    contact: 'contact email mail reach connect linkedin leetcode phone call message touch',
    resume: 'resume cv',
    ai: 'ai ml machine learning nlp model deep genai agent neural',
    hire: 'hire hiring strength standout fit value recruit recruiter',
    metrics: 'metric number result impact achievement accomplishment win proud outcome',
    now: 'now currently current latest recent recently today lately',
    location: 'where location based live lives city country located',
    greeting: 'hi hello hey yo sup hola namaste hiya',
    thanks: 'thanks thank thx ty cheers',
  };
  const PHRASES = [
    [/\b(this|the|your) (site|website|page|thing)\b|\bhow (does|do) (this|it|you) work|\bwho are you\b|\bare you (an? )?(ai|bot|real|human|llm|gpt|chatbot)\b|\bwhat are you\b/, 'site'],
    [/\bwhy (should|would|hire|him|syon)\b/, 'hire'],
    [/\bmachine learning\b|\bartificial intelligence\b|\bdeep learning\b/, 'ai'],
    [/\bget in touch\b|\breach (out|him)\b/, 'contact'],
    [/^(about|tell me about|who is|who's) (him|syon|yourself|the person)\b|^about$/, 'about'],
    [/^\s*(syon( duke)?( abraham)?|him|he)\s*\??\s*$/, 'about'],
  ];

  const single = new Map();  // word → hit
  const multi = [];          // [phrase, hit]
  const put = (key, hit) => {
    key = fold(key);
    if (key.includes(' ')) multi.push([key, hit]);
    else { if (!single.has(key)) single.set(key, hit); const s = stem(key); if (!single.has(s)) single.set(s, hit); }
  };
  KB.projects.forEach(p => p.aliases.forEach(a => put(a, { kind: 'project', v: p.id })));
  KB.experience.forEach(e => e.aliases.forEach(a => put(a, { kind: 'job', v: e.id })));
  KB.education.forEach(e => e.aliases.forEach(a => put(a, { kind: 'edu', v: e.id })));
  Object.entries(KB.skillAliases).forEach(([a, canon]) => put(a, { kind: 'skill', v: canon }));
  Object.entries(CONCEPTS).forEach(([c, words]) => words.split(' ').forEach(w => put(w, { kind: 'concept', v: c })));
  multi.sort((a, b) => b[0].length - a[0].length);
  const fuzzyKeys = [...single.keys()].filter(k => k.length >= 4);

  // ---------- facts for search (BM25) ----------
  const FACTS = [];
  const fact = (text, label, ref) => FACTS.push({ text, label, ref, toks: tokens(text).map(t => stem(t.w)).filter(w => !STOP.has(w)) });
  KB.projects.forEach(p => { fact(`${p.name} is ${p.one}.`, p.name, p.id); p.points.forEach(t => fact(t, p.name, p.id)); });
  KB.experience.forEach(e => { fact(`${e.role} at ${e.company}, ${e.date}.`, e.company, e.id); e.points.forEach(t => fact(t, e.company, e.id)); });
  KB.education.forEach(e => fact(`${e.what} at ${e.school}, ${e.place}, ${e.date}.`, e.short, e.id));
  Object.entries(KB.skills).forEach(([g, list]) => fact(`${g}: ${list.join(', ')}.`, 'Skills', 'skills'));
  fact(KB.person.bio, 'About', 'about');
  const DF = new Map(); FACTS.forEach(f => new Set(f.toks).forEach(w => DF.set(w, (DF.get(w) || 0) + 1)));
  const AVG = FACTS.reduce((a, f) => a + f.toks.length, 0) / FACTS.length;
  function search(terms, n = 3) {
    const q = [...new Set(terms.map(stem))].filter(w => DF.has(w));
    if (!q.length) return [];
    return FACTS.map(f => {
      let s = 0;
      q.forEach(w => {
        const tf = f.toks.filter(x => x === w).length; if (!tf) return;
        const idf = Math.log(1 + (FACTS.length - DF.get(w) + .5) / (DF.get(w) + .5));
        s += idf * tf * 2.2 / (tf + 1.2 * (.25 + .75 * f.toks.length / AVG));
      });
      return { f, s };
    }).filter(r => r.s > .9).sort((a, b) => b.s - a.s).slice(0, n);
  }

  // ---------- understanding ----------
  function analyze(text) {
    const norm = fold(text);
    const hits = [], covered = new Array(norm.length).fill(false), known = new Array(norm.length).fill(false);
    const mark = (i, j, arr) => { for (let k = i; k < j; k++) arr[k] = true; };
    for (const [re, c] of PHRASES) for (const m of norm.matchAll(new RegExp(re, 'g'))) { hits.push({ kind: 'concept', v: c, pos: m.index }); mark(m.index, m.index + m[0].length, known); mark(m.index, m.index + m[0].length, covered); }
    for (const [ph, hit] of multi) {
      const re = new RegExp(`(^|[^\\p{L}\\p{N}])(${ph.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})(?![\\p{L}\\p{N}])`, 'gu');
      for (const m of norm.matchAll(re)) {
        const i = m.index + m[1].length, j = i + m[2].length;
        if (covered.slice(i, j).some(Boolean)) continue;
        hits.push({ ...hit, pos: i }); mark(i, j, covered); mark(i, j, known);
      }
    }
    const terms = [];
    for (const t of tokens(text)) {
      if (covered[t.i]) continue;
      let hit = single.get(t.w) || single.get(stem(t.w));
      if (!hit && t.w.length >= 4 && !STOP.has(t.w)) {
        const max = t.w.length >= 7 ? 2 : 1;
        let best = null, bd = max + 1;
        for (const k of fuzzyKeys) { const d = lev(t.w, k, max); if (d < bd) { bd = d; best = k; if (!d) break; } }
        if (best) hit = single.get(best);
      }
      if (hit) { hits.push({ ...hit, pos: t.i }); mark(t.i, t.j, known); continue; }
      if (PERSON.has(t.w)) { mark(t.i, t.j, known); continue; }
      if (STOP.has(t.w)) continue;
      terms.push(t.w);
      if (DF.has(stem(t.w))) mark(t.i, t.j, known);
    }
    hits.sort((a, b) => a.pos - b.pos);
    return { hits, terms, known };
  }

  // ---------- answer blocks ----------
  const lead = html => ({ t: 'lead', html });
  const text = html => ({ t: 'text', html });
  const rows = list => ({ t: 'rows', rows: list });
  const bullets = items => ({ t: 'bullets', items });
  const scene = (name, frame) => ({ t: 'scene', name, frame });
  const links = list => ({ t: 'links', links: list });
  const P = id => KB.projects.find(p => p.id === id);
  const J = id => KB.experience.find(e => e.id === id);
  const E = id => KB.education.find(e => e.id === id);
  const L = KB.person.links;

  const A = {
    about: () => [
      lead(`<b>${KB.person.name}</b> is an AI engineer in Bangalore.`),
      text(`${KB.person.bio} He studies Computer Science &amp; Engineering (AI/ML) at CHRIST University, and spent 2026 on two machine-learning internships.`),
    ],
    projects: () => [
      lead(`<b>Five projects</b>, all from 2026.`),
      rows(KB.projects.map(p => ({ title: p.name, meta: `${cap(p.one)} · ${p.date.split(' ')[0]}`, q: p.name }))),
    ],
    experience: () => [
      lead(`<b>Two machine-learning internships</b>, both in 2026.`),
      rows(KB.experience.map(e => ({ title: e.company, meta: `${e.role} · ${e.date}`, q: e.company }))),
    ],
    skills: () => [
      lead(`<b>Python</b> and <b>TypeScript</b>, with <b>PyTorch</b> and <b>Hugging Face</b> for models and Postgres underneath.`),
      rows(Object.entries(KB.skills).map(([g, list]) => ({ title: g, meta: list.join(', ') }))),
    ],
    education: () => [
      lead(`<b>B.Tech in Computer Science &amp; Engineering</b>, specialising in AI/ML, at CHRIST University.`),
      rows(KB.education.map(e => ({ title: e.short, meta: `${e.what} · ${e.date}` }))),
    ],
    contact: () => [
      lead(`The quickest way is <b>email</b>.`),
      links([{ label: KB.person.email, copy: KB.person.email }, { label: 'LinkedIn', href: L.linkedin }, { label: 'GitHub', href: L.github }, { label: 'LeetCode', href: L.leetcode }, { label: 'Résumé', href: L.resume }]),
    ],
    resume: () => [
      lead(`<b>His résumé</b> is one click away.`),
      links([{ label: 'Résumé (PDF)', href: L.resume }, { label: 'LinkedIn', href: L.linkedin }, { label: KB.person.email, copy: KB.person.email }]),
    ],
    ai: () => [
      lead(`<b>AI is the through-line</b> of his work.`),
      rows([
        { title: 'Within', meta: 'Retrieval that cites the chunks it used', q: 'Within' },
        { title: 'FlyRank AI', meta: 'Ranking model · Precision@50 0.24 → 0.68', q: 'FlyRank AI' },
        { title: 'Accesco Living', meta: 'Fine-tuned 238M-parameter MuRIL transformer', q: 'Accesco Living' },
        { title: 'Fay', meta: 'LLM deliberately kept out of the decision path', q: 'Fay' },
      ]),
    ],
    hire: () => [
      lead(`<b>Three things</b> his work keeps showing.`),
      bullets([
        `<b>He measures against baselines.</b> 0.62 macro-F1 against a 53.4% majority-class baseline; Precision@50 from 0.24 to 0.68 over a rule-based one.`,
        `<b>He makes AI inspectable.</b> Answers that cite their sources, read-only LLM-written SQL, and an LLM kept out of a dispatch decision.`,
        `<b>He ships with tests.</b> 223/223 passing at merge at Accesco Living; 37 and 45 Vitest tests on Fay and Mark.`,
      ]),
      links([{ label: 'Résumé', href: L.resume }, { label: KB.person.email, copy: KB.person.email }]),
    ],
    metrics: () => [
      lead(`<b>The numbers</b>, all from shipped work.`),
      rows([
        { title: '0.24 → 0.68', meta: 'Precision@50 · FlyRank AI', q: 'FlyRank AI' },
        { title: '3,586', meta: 'Ranked recommendations · FlyRank AI', q: 'FlyRank AI' },
        { title: '0.62', meta: 'Macro-F1, +10 pts over baseline · Accesco Living', q: 'Accesco Living' },
        { title: '223/223', meta: 'Tests passing at merge · Accesco Living', q: 'Accesco Living' },
        { title: '40 · 8 · 15', meta: 'Units, hospitals, zones simulated · Fay', q: 'Fay' },
      ]),
    ],
    now: () => [
      lead(`Right now he’s <b>studying at CHRIST University</b> and building.`),
      text(`His most recent project is <b>Traver</b> (October 2026). His last internship was at <b>FlyRank AI</b>, through September 2026.`),
    ],
    location: () => [
      lead(`<b>Bangalore, India.</b>`),
      text(`He studies at CHRIST University there. His FlyRank AI internship lists Chicago, IL.`),
    ],
    site: () => [
      lead(`<b>A small retrieval engine</b>, running in your browser.`),
      text(`It reads everything Syon has written down — résumé, projects, experience — understands what you type, and composes the answer from those facts only. Words it understands turn dark as you type. Your questions are saved in this browser, so they’re here when you come back.`),
    ],
    greeting: () => [lead(`<b>Hi.</b> Ask anything about Syon.`)],
    thanks: () => [lead(`<b>Anytime.</b>`)],
  };
  const cap = s => s[0].toUpperCase() + s.slice(1);

  function project(p) {
    return [
      lead(`<b>${p.name}</b> — ${p.one}.`),
      text([p.context, p.date, p.stack.join(', ')].filter(Boolean).join(' · ')),
      scene(p.scene, p.frame),
      bullets(p.points),
      links([{ label: p.link[0], href: p.link[1] }]),
    ];
  }
  function job(e) {
    return [
      lead(`<b>${e.role}</b> at ${e.company}.`),
      text(`${e.date} · ${e.place} · ${e.stack.join(', ')}`),
      scene(e.scene, e.frame),
      bullets(e.points),
    ];
  }
  function edu(e) {
    return [lead(`<b>${e.what}</b>.`), text(`${e.school}, ${e.place} · ${e.date}`)];
  }

  const TERMS = {
    'Hugging Face': ['hugging face', 'transformers', 'muril'], PostgreSQL: ['postgres'], LLM: ['llm'], RAG: ['rag', 'retriev'],
    pgvector: ['pgvector', 'embedding'], 'Chrome Extension (MV3)': ['chrome extension'], Vitest: ['vitest', 'tests'], C: [],
    'scikit-learn': ['scikit-learn', 'logistic regression', 'random forest', 'decision tree'], 'Claude Code': ['claude code'],
  };
  function skill(canon) {
    const terms = TERMS[canon] || [canon.toLowerCase()];
    const uses = [];
    const scan = (label, q, stack, pts) => {
      const inStack = stack.some(s => terms.some(t => s.toLowerCase().includes(t)));
      const pt = pts.find(x => terms.some(t => x.toLowerCase().includes(t)));
      if (pt) uses.push({ label, q, html: highlight(pt, terms) });
      else if (inStack) uses.push({ label, q, html: `Part of the stack: ${stack.join(', ')}.` });
    };
    KB.projects.forEach(p => scan(p.name, p.name, p.stack, p.points));
    KB.experience.forEach(e => scan(e.company, e.company, e.stack, e.points));
    const group = Object.entries(KB.skills).find(([, l]) => l.some(s => s.toLowerCase().includes(canon.toLowerCase()) || terms.some(t => s.toLowerCase().includes(t))));
    if (uses.length) return [
      lead(`<b>${canon}</b> — yes, in ${uses.length === 1 ? 'one place' : uses.length + ' places'}.`),
      bullets(uses.map(u => `<b>${u.label}.</b> ${u.html}`)),
    ];
    if (group) return [lead(`<b>${canon}</b> is on his résumé, under ${group[0]}.`)];
    return [lead(`Nothing on <b>${canon}</b> yet.`)];
  }
  function highlight(s, terms) {
    let out = esc(s);
    terms.forEach(t => { if (t) out = out.replace(new RegExp(`(${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[\\w-]*)`, 'i'), '<b>$1</b>'); });
    return out;
  }

  function follow(shown) {
    const all = [['Projects', 'projects'], ['Experience', 'experience'], ['Skills', 'skills'], ['Why hire him', 'why hire him'], ['Contact', 'contact']];
    return { t: 'follow', items: all.filter(([, q]) => !shown.has(q.split(' ')[0])).slice(0, 3).map(([label, q]) => ({ label, q })) };
  }

  function ask(q) {
    const { hits, terms } = analyze(q);
    const out = [], shown = new Set();
    const seen = new Set();
    const ents = hits.filter(h => h.kind !== 'concept' && !seen.has(h.kind + h.v) && seen.add(h.kind + h.v));
    let cons = [...new Set(hits.filter(h => h.kind === 'concept').map(h => h.v))];

    if (ents.length) {
      ents.slice(0, 3).forEach(h => {
        if (h.kind === 'project') out.push(...project(P(h.v)));
        if (h.kind === 'job') { out.push(...job(J(h.v))); shown.add('experience'); }
        if (h.kind === 'edu') { out.push(...edu(E(h.v))); shown.add('education'); }
        if (h.kind === 'skill') { out.push(...skill(h.v)); shown.add('skills'); }
        if (h.kind === 'project') shown.add('projects');
      });
    } else if (cons.length) {
      const real = cons.filter(c => c !== 'greeting' && c !== 'thanks');
      if (real.length) cons = real;
      if (cons.includes('ai') && cons.includes('experience')) cons = cons.filter(c => c !== 'ai');
      if (cons.includes('ai') && cons.includes('projects')) cons = cons.filter(c => c !== 'projects');
      if (cons.includes('resume') && cons.includes('contact')) cons = cons.filter(c => c !== 'contact');
      cons.slice(0, 3).forEach(c => { out.push(...A[c]()); shown.add(c === 'hire' ? 'why' : c); });
    }
    if (!out.length) {
      const found = search(terms);
      if (found.length) {
        out.push(lead(`Here’s what matches <b>${esc(terms.join(' '))}</b>.`));
        out.push(bullets(found.map(r => `<b>${r.f.label}.</b> ${highlight(r.f.text, terms.map(stem))}`)));
      } else {
        out.push(lead(`Nothing on <b>“${esc(q.trim())}”</b> yet.`));
        out.push(text(`Try his projects, experience or skills — or ask what he’s doing now.`));
      }
    }
    out.push(follow(shown));
    return out;
  }

  // per-character "understood" flags, for colouring the words as they're typed
  function recognize(text) { return analyze(text).known; }

  window.Engine = { ask, recognize, analyze };
})();
