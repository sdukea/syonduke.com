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
    "so ok okay hmm um any every one ones into than then out up down over his him he her she syon syons duke abraham himself good great bad well").split(' '));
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
    hire: 'hire hiring strength strengths standout fit value recruit worth',
    recruiter: 'recruiter recruiters faang maang google microsoft apple nvidia openai anthropic meta amazon deepmind interview interviewer screen screening shortlist candidate',
    metrics: 'metric number numbers result results impact achievement accomplishment win outcome stats statistic measured measure',
    weakness: 'weakness weaknesses gap gaps lacking lack downside downsides concern concerns flaw flaws weak shortcoming shortcomings risk risks',
    personal: 'hobby hobbies free fun food favourite favorite music movie movies film sport sports family age old girlfriend boyfriend married religion pet pets birthday height personality',
    future: 'goal goals future plan plans ambition ambitions dream dreams aspire aspiration vision',
    team: 'team teams teamwork lead leads leading collaborate collaboration collaborative leader leadership led manage managed communication',
    best: 'best strongest impressive proudest biggest hardest challenging toughest flagship',
    available: 'available availability opportunity opportunities relocate relocation visa notice joining fulltime full-time seeking',
    now: 'now currently current latest recent recently today lately',
    location: 'where location based live lives city country located',
    greeting: 'hi hello hey yo sup hola namaste hiya',
    thanks: 'thanks thank thx ty cheers',
  };
  const PHRASES = [
    [/\b(this|the|your) (site|website|page|thing)\b|\bhow (does|do) (this|it|you) work|\bwho are you\b|\bare you (an? )?(ai|bot|real|human|llm|gpt|chatbot)\b|\bwhat are you\b/, 'site'],
    [/\bwhy (should|would|hire|him|syon)\b/, 'hire'],
    [/\b(open to work|looking for (a )?(job|role|work|internship)|can (he|syon) start)\b/, 'available'],
    [/\b(what('s| is) (he|syon) like|free time|spare time|for fun)\b/, 'personal'],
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
  // ---------- briefs: written for a recruiter with two minutes, readable by anyone ----------
  const voice = (open, close) => ({ t: 'voice', open, close });
  const para = html => ({ t: 'para', html });
  const lines = items => ({ t: 'lines', items });
  const take = (html, label) => ({ t: 'take', html, label });
  const n = k => ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][k] || k;
  const cap = s => s[0].toUpperCase() + s.slice(1);
  const nameOf = id => (KB.projects.find(p => p.id === id) || {}).name;
  const metricLine = x => x.metric ? ` ${x.metric.v}: ${x.metric.l}.` : '';
  const measured = KB.projects.filter(p => p.metric);
  const L = KB.person.links;

  const A = {
    about: f => [
      voice(f ? 'The recruiter version, then.' : 'Here’s the 20-second version of Syon.'),
      para(`An AI engineer in Bangalore, studying Computer Science (AI/ML) at CHRIST University, with two machine-learning internships behind him in 2026. ${KB.person.bio}`),
      lines([
        `At FlyRank AI, Precision@50 went from 0.24 → 0.68 against a rule-based ranker.`,
        `On Bug Match, ranking by the reporter’s words found the right bug 62% of the time, against 39–46% for form filters, on 272 real reports.`,
        `In Tessel, false alarms fell from 26% of hours to under 0.06%.`,
      ]),
    ],
    projects: f => {
      const top = KB.projects.filter(p => p.metric), rest = KB.projects.filter(p => !p.metric);
      return [
        voice(f ? 'Here’s how I’d brief a recruiter on his projects.' : `${cap(n(KB.projects.length))} projects. The short version first.`),
        para(`The pattern: he measures before he believes. Bug Match and Tessel were tested on real public data before they were built; Folio is going below the API into how models are served.`),
        lines(top.map(p => `<b>${p.name}</b>, ${p.one}.${metricLine(p)}`)),
        para(`Also: ${rest.map(p => `<b>${p.name}</b> (${p.one})`).join(', ')}.`),
        take(`If you have two minutes, read Bug Match and FlyRank AI. They’re the clearest proof he can turn a question into a measured result.`),
      ];
    },
    experience: f => [
      voice(f ? 'Two internships, and here’s what a recruiter should notice.' : 'Two machine-learning internships, back to back in 2026.'),
      para(`Both ended with a number measured against a baseline, which is rarer than it should be.`),
      lines(KB.experience.map(e => `<b>${e.company}</b>, ${e.role}, ${e.date}.${metricLine(e)}`)),
      take(`Short tenures, real scope: he scoped the problem, built the data pipeline, picked the model and shipped the result in both.`),
    ],
    skills: () => [
      voice('The short version: Python and TypeScript, with PyTorch and Hugging Face for models and Postgres underneath.', 'Ask what he built with any of them; the list is the boring part.'),
      rows(Object.entries(KB.skills).map(([g, list]) => ({ title: g, meta: list.join(', ') }))),
    ],
    education: () => [
      voice('Still a student, and building like he isn’t.'),
      rows(KB.education.map(e => ({ title: e.short, meta: `${e.what}, ${e.date}` }))),
    ],
    contact: () => [
      voice('Easiest is email. He actually reads it.'),
      links([{ label: KB.person.email, copy: KB.person.email }, { label: 'LinkedIn', href: L.linkedin }, { label: 'GitHub', href: L.github }, { label: 'LeetCode', href: L.leetcode }, { label: 'Résumé', href: L.resume }]),
    ],
    resume: () => [
      voice('His résumé is one click away.'),
      links([{ label: 'Résumé (PDF)', href: L.resume }, { label: 'LinkedIn', href: L.linkedin }, { label: KB.person.email, copy: KB.person.email }]),
    ],
    ai: f => [
      voice('AI is the through-line. Here’s where it shows up.'),
      lines([
        `<b>FlyRank AI</b>: a ranking model, Precision@50 0.24 → 0.68 over a rule-based baseline.`,
        `<b>Accesco Living</b>: a fine-tuned 238M-parameter MuRIL transformer, 0.62 macro-F1.`,
        `<b>Folio</b>: an LLM inference engine from scratch, with paged and quantized KV caches.`,
        `<b>Within</b>: RAG on raw Postgres where every answer cites its chunk.`,
        `<b>Fay</b> and <b>Bug Match</b>: places he chose not to let an LLM decide, and said why.`,
      ]),
      take(`He’s comfortable on both sides of the API: training and evaluating models, and building the systems that serve them safely.`),
    ],
    hire: f => [
      voice(f ? 'For a recruiter, here’s my case in three lines.' : 'Fair question. Here’s my case.'),
      lines([
        `He measures against baselines. 0.24 → 0.68 Precision@50 at FlyRank AI, ten points over a majority baseline at Accesco Living, and 62% against 39–46% on Bug Match.`,
        `He knows when not to use an LLM. Fay dispatches with an exact algorithm, Bug Match matches deterministically, and Hang Up never tells the model the secret it guards.`,
        `He ships with tests. 223/223 passing at merge at Accesco Living, 45 on Mark, 37 on Fay, 16 on Bug Match.`,
      ]),
      take(`Early career, so judge the evidence rather than the titles. Every claim above links to code you can read.`),
      links([{ label: 'Résumé', href: L.resume }, { label: KB.person.email, copy: KB.person.email }]),
    ],
    metrics: () => [
      voice('The numbers, each against something simpler.'),
      rows([
        ...KB.experience.filter(e => e.metric).map(e => ({ title: e.metric.v, meta: `${e.metric.l} (${e.company})`, q: e.company })),
        ...measured.map(p => ({ title: p.metric.v, meta: `${p.metric.l} (${p.name})`, q: p.name })),
      ]),
    ],
    weakness: () => [
      voice('Fair. Here’s what I’d flag if I were screening him.'),
      lines([
        `Early career: two internships, no full-time role yet, and he’s partway through a B.Tech that started in July 2025.`,
        `Some results are modest or not yet measured: 0.62 macro-F1 at Accesco Living with 49% recall on the hate class, and Folio has no benchmarks yet.`,
        `Several projects are hackathon or team builds, so ask him which parts were his.`,
      ]),
      take(`None of this is hidden. He writes it in his own READMEs, which is rather the point.`, 'Worth knowing'),
    ],
    personal: () => [
      voice('He keeps that one offline. I only know his work.'),
      para(`What I can tell you: he builds things on weekends that most people only read about, like an LLM inference engine and a voice game where you play the scammer.`),
    ],
    future: () => [
      voice('Right now: finishing his B.Tech and building Folio, an inference engine for edge hardware.'),
      para(`For anything further out, ask him directly. He answers email.`),
      links([{ label: KB.person.email, copy: KB.person.email }, { label: 'LinkedIn', href: L.linkedin }]),
    ],
    team: () => [
      voice('Mostly a builder who works well in a small team.'),
      lines([
        `<b>Folio</b> is a three-person build, each person owning one layer end to end and able to explain the other two.`,
        `<b>Fay</b> was built for the SprintStack ’26 hackathon.`,
        `At <b>Accesco Living</b> he took on a second system as a self-directed stretch and shipped it with 223/223 tests passing at merge.`,
      ]),
    ],
    best: () => [
      voice('If I had to pick one: Bug Match.'),
      para(`Before writing code, he replayed 272 real duplicate reports from six public Jira trackers and found the obvious design (ask for component and version, then filter) kept the right bug only 39–46% of the time. Ranking by the customer’s own words got 62% into the top 5. He built that instead.`),
      take(`Close second: FlyRank AI, where Precision@50 went from 0.24 → 0.68 over the rule it replaced.`, 'Runner-up'),
    ],
    available: () => [
      voice('Best asked directly.'),
      para(`He’s a B.Tech student in Bangalore with two machine-learning internships done in 2026.`),
      links([{ label: KB.person.email, copy: KB.person.email }, { label: 'LinkedIn', href: L.linkedin }, { label: 'Résumé', href: L.resume }]),
    ],
    now: () => [
      voice('Right now he’s studying at CHRIST University and building.'),
      para(`His newest work is Bug Match (December 2026) and Folio, still in progress. His last internship, at FlyRank AI, ended in September 2026.`),
    ],
    location: () => [voice('Bangalore, India.'), para(`He studies at CHRIST University there. His FlyRank AI internship lists Chicago, IL.`)],
    site: () => [
      voice('A small retrieval engine, running in your browser.'),
      para(`It reads only what Syon has written down (résumé, projects, experience) and composes answers from those facts. Nothing is invented, and what you uncover is saved in this browser.`),
    ],
    greeting: () => [voice('Hey. I know Syon’s work better than he’d like. Go on, ask.')],
    thanks: () => [voice('Anytime.')],
  };

  function project(p) {
    return [
      lead(`<b>${p.name}</b> — ${p.one}.`),
      text([p.context, p.date, p.stack.join(', ')].filter(Boolean).join(' · ')),
      bullets(p.points),
      p.shows && take(p.shows),
      links([{ label: p.link[0], href: p.link[1] }]),
    ].filter(Boolean);
  }
  function job(e) {
    return [
      lead(`<b>${e.role}</b> at ${e.company}.`),
      text(`${e.date} · ${e.place} · ${e.stack.join(', ')}`),
      bullets(e.points),
      e.shows && take(e.shows),
    ].filter(Boolean);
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


  function glossary(q) {
    const f = fold(q);
    if (!/\b(what|whats|what's|explain|define|meaning|mean|means|how does|how do)\b/.test(f) && f.split(/\s+/).length > 3) return null;
    const g = KB.glossary.find(x => x.k.some(k => new RegExp(`(^|[^\\w])${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^\\w]|$)`).test(f)));
    if (!g) return null;
    return [voice(`${g.name}, quickly.`), para(g.def), take(g.use, 'In his work')];
  }

  // where to send them next: the things not yet seen, strongest first
  const NEXT = [
    ...['proj:bugmatch', 'exp:flyrank', 'proj:tessel', 'proj:folio', 'exp:accesco', 'proj:within', 'proj:fay', 'proj:hangup', 'proj:mark', 'proj:traver', 'proj:pillow'].map(id => {
      const [kind, key] = id.split(':');
      const x = kind === 'exp' ? KB.experience.find(e => e.id === key) : KB.projects.find(p => p.id === key);
      return { id, hook: x.hook, q: (x.company || x.name).toLowerCase(), label: x.company || x.name };
    }),
    { id: 'edu:christ', hook: 'Want to know where he studies?', q: 'education', label: 'Education' },
    { id: 'skills', hook: 'Want the short list of what he works in?', q: 'skills', label: 'Skills' },
    { id: 'hire', hook: 'Want my three-line case for hiring him?', q: 'why hire him', label: 'Why hire him' },
    { id: 'weakness', hook: 'Want the honest gaps too? Every candidate has them.', q: 'what are his weaknesses', label: 'Honest gaps' },
    { id: 'contact', hook: 'Want his email?', q: 'contact', label: 'Contact' },
  ];
  const nextBlock = skip => ({ t: 'next', items: NEXT.filter(x => !skip.has(x.id)) });

  function ask(q) {
    const g = glossary(q);
    const { hits, terms } = analyze(q);
    const out = [], skip = new Set();
    const seen = new Set();
    const ents = hits.filter(h => h.kind !== 'concept' && !seen.has(h.kind + h.v) && seen.add(h.kind + h.v));
    let cons = [...new Set(hits.filter(h => h.kind === 'concept').map(h => h.v))];
    const frame = cons.includes('recruiter');
    cons = cons.filter(c => c !== 'recruiter');
    const broad = ['projects', 'experience', 'education', 'metrics', 'hire'];
    const ORDER = ['weakness', 'best', 'team', 'available', 'future', 'metrics', 'hire', 'projects', 'experience', 'skills', 'education', 'ai', 'about', 'resume', 'contact', 'now', 'location', 'site', 'personal', 'greeting', 'thanks'];
    cons.sort((x, y) => ORDER.indexOf(x) - ORDER.indexOf(y));
    const unknown = terms.filter(t => t.length > 1 && !DF.has(stem(t)));

    if (g) out.push(...g);
    else if (!ents.length && cons[0] === 'skills' && unknown.length) {
      const what = unknown.join(' ');
      out.push(voice(`Nothing on ${esc(what)} in anything he’s written down, so I won’t claim it.`),
        para(`Here’s what is there, if something close helps.`),
        rows(Object.entries(KB.skills).map(([g2, list]) => ({ title: g2, meta: list.join(', ') }))));
      skip.add('skills');
    }
    else if (ents.length && !(ents.every(h => h.kind === 'skill') && cons.some(c => broad.includes(c)))) {
      ents.slice(0, 2).forEach(h => {
        if (h.kind === 'project') { out.push(...project(P(h.v))); skip.add('proj:' + h.v); }
        if (h.kind === 'job') { out.push(...job(J(h.v))); skip.add('exp:' + h.v); }
        if (h.kind === 'edu') { out.push(...edu(E(h.v))); skip.add('edu:' + h.v); }
        if (h.kind === 'skill') { out.push(...skill(h.v)); skip.add('skills'); }
      });
    } else if (cons.length || frame) {
      const real = cons.filter(c => c !== 'greeting' && c !== 'thanks');
      if (real.length) cons = real;
      if (cons.includes('ai') && cons.includes('experience')) cons = cons.filter(c => c !== 'ai');
      if (cons.includes('ai') && cons.includes('projects')) cons = cons.filter(c => c !== 'ai');
      if (cons.includes('best') && cons.includes('projects')) cons = ['best'];
      if (cons.includes('resume') && cons.includes('contact')) cons = cons.filter(c => c !== 'contact');
      if (cons.includes('weakness')) cons = ['weakness'];
      if (!cons.length) cons = ['hire'];
      cons.slice(0, 1).forEach(c => { out.push(...A[c](frame)); skip.add(c === 'experience' ? 'exp' : c); });
      if (cons[0] === 'projects') KB.projects.forEach(p => skip.add('proj:' + p.id));
      if (cons[0] === 'experience') KB.experience.forEach(e => skip.add('exp:' + e.id));
      if (cons[0] === 'education') skip.add('edu:christ');
    }
    if (!out.length) {
      const found = search(terms);
      if (found.length) {
        out.push(voice(`Here’s what I have on “${esc(terms.join(' '))}”.`));
        out.push(lines(found.map(r => `<b>${r.f.label}</b>: ${highlight(r.f.text, terms.map(stem))}`)));
      } else {
        const what = unknown.length ? `Nothing on “${esc(unknown.slice(0, 3).join(' '))}” in what he’s written down` : `I don’t have that one`;
        out.push(voice(`${what}, and I won’t make it up. Here’s the 20-second version instead.`));
        out.push(...A.about(false).slice(1));
      }
    }
    out.push(nextBlock(skip));
    return out;
  }

  // per-character "understood" flags, for colouring the words as they're typed
  function recognize(text) { return analyze(text).known; }

  window.Engine = { ask, recognize, analyze };
})();
