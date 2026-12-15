// Everything the site knows about Syon. Sourced only from his résumé, his repos and his site.
// The engine answers from this file and nothing else — if it isn't here, the site says so.
window.KB = {
  person: {
    name: 'Syon Duke Abraham',
    title: 'AI Engineer',
    city: 'Bangalore, India',
    email: 'syondukea@gmail.com',
    links: {
      github: 'https://github.com/sdukea',
      linkedin: 'https://www.linkedin.com/in/syondukeabraham/',
      leetcode: 'https://leetcode.com/u/sdukea/',
      resume: 'resume.pdf',
    },
    bio: 'He builds machine-learning systems that show their work — retrieval that cites its sources, rankers with audited features, and models measured against honest baselines.',
  },

  projects: [
    {
      id: 'within', name: 'Within', ai: true, date: 'September 2026', context: 'Independent',
      one: 'an AI-native knowledge base you can inspect',
      stack: ['Python', 'FastAPI', 'PostgreSQL', 'pgvector', 'React', 'Hugging Face'],
      scene: 'within', frame: 'wide',
      link: ['GitHub', 'https://github.com/sdukea/within'],
      aliases: ['within', 'knowledge base', 'knowledge database', 'rag project'],
      points: [
        'Built a RAG knowledge base on raw Postgres with four inspectable retrievers — metadata, tsvector full-text, pgvector HNSW and a reciprocal-rank-fusion hybrid — producing answers with clickable chunk citations.',
        'Made LLM-generated SQL safe to run: single-SELECT validation, a table allowlist, read-only 5-second transactions and forced row-level security, so a query can’t read another user’s rows.',
        'Moved embeddings to Hugging Face’s hosted inference API after PyTorch was OOM-killed on a 512 MB Render instance, keeping the same 384-d vector space so stored vectors stayed valid.',
      ],
    },
    {
      id: 'fay', name: 'Fay', ai: true, date: 'September 2026', context: 'SprintStack ’26 hackathon',
      one: 'a real-time emergency-dispatch console for Bengaluru',
      stack: ['TypeScript', 'Next.js', 'PostgreSQL', 'Mapbox', 'Gemini'],
      scene: 'fay', frame: 'wide',
      link: ['GitHub', 'https://github.com/sdukea/fay-winner'],
      aliases: ['fay', 'dispatch', 'emergency', 'sprintstack', 'hackathon', 'hungarian'],
      points: [
        'Built a live 3D map of Bengaluru simulating 40 units, 8 hospitals and 15 zones, with approve/override dispatch, stress-test scenarios and event replay.',
        'Implemented an O(n³) Hungarian-algorithm solver from scratch for board-wide unit–incident assignment on ETA, compatibility, severity and hospital load, run beside a greedy nearest-unit baseline.',
        'Kept the LLM out of the decision path, and covered it with 37 Vitest tests.',
      ],
    },
    {
      id: 'mark', name: 'Mark', date: 'September 2026', context: 'Chrome extension',
      one: 'a Chrome extension that fills university marks from Excel',
      stack: ['TypeScript', 'React', 'Chrome Extension (MV3)'],
      scene: 'mark', frame: 'wide',
      link: ['GitHub', 'https://github.com/sdukea/mark'],
      aliases: ['mark', 'espro', 'erp', 'marks', 'excel'],
      points: [
        'Fills ESPro ERP marks from Excel, matching students by register number with nine explicit match statuses and a read-back verification pass.',
        'Tested with 45 Vitest tests against a mock ERP page.',
      ],
    },
    {
      id: 'traver', name: 'Traver', date: 'October 2026', context: 'Independent',
      one: 'animated tree and linked-list traversals',
      stack: [],
      scene: 'traver', frame: 'tall',
      link: ['Open Traver', 'https://sdukea.github.io/traver/'],
      aliases: ['traver', 'traversal', 'traversals', 'tree', 'linked list'],
      points: [
        'Animated tree and linked-list traversals with live code and call stacks.',
        'Includes an exam-ready outline trick, made for the CSE333 course.',
      ],
    },
    {
      id: 'pillow', name: 'Pillow', date: 'September 2026', context: 'Independent',
      one: 'a step-by-step tracer that makes LeetCode solutions visible',
      stack: [],
      scene: 'pillow', frame: 'tall',
      link: ['Open Pillow', 'https://sdukea.github.io/pillow/'],
      aliases: ['pillow', 'tracer', 'leetcode tracer', 'visualizer', 'visualiser'],
      points: [
        'A step-by-step code tracer that makes LeetCode solutions visible, line by line.',
      ],
    },
  ],

  experience: [
    {
      id: 'flyrank', company: 'FlyRank AI', role: 'Machine Learning Engineer Intern', date: 'July – September 2026', place: 'Chicago, IL',
      scene: 'flyrank', frame: 'wide',
      aliases: ['flyrank', 'fly rank', 'flyrank ai', 'refresh', 'prioritization', 'prioritisation'],
      one: 'a refresh-prioritization model, about 3× better than the rule-based baseline',
      points: [
        'Scoped a content-refresh prioritization problem and built a leak-audited feature pipeline — 44 signals across 30K pages — with a data contract and automated leakage checks before any modeling.',
        'Lifted precision about 3× over a rule-based baseline (Precision@50: 0.24 → 0.68) by engineering features and benchmarking logistic regression, a decision tree and a random forest on a client-holdout split.',
        'Shipped a decision-support refresh system that turns model scores into a four-action playbook, surfacing 3,586 high-confidence recommendations (12% of 30K pages) as a ranked reviewer shortlist.',
      ],
      stack: ['Python', 'scikit-learn', 'pandas', 'NumPy'],
    },
    {
      id: 'accesco', company: 'Accesco Living', role: 'Machine Learning Engineer Intern', date: 'June – August 2026', place: 'Bangalore, KA',
      scene: 'muril', frame: 'tall',
      aliases: ['accesco', 'accesco living', 'muril', 'hate speech', 'hindi'],
      one: 'a fine-tuned 238M-parameter MuRIL transformer for Hindi hate speech',
      points: [
        'Built and fine-tuned a 238M-parameter MuRIL transformer (Hugging Face, PyTorch) for Hindi hate-speech detection on a 12.2K-sample dataset, with custom preprocessing, tokenization and a Hugging Face Trainer pipeline.',
        'Resolved a transformers API-breaking bug that blocked training, then built a custom precision/recall/F1 evaluation harness: 63.4% test accuracy and 0.62 macro-F1, ten points over the 53.4% majority-class baseline.',
        'As a self-directed stretch, took on an event-driven purchase-coverage engine (FastAPI, PostgreSQL, Kafka): an idempotent consumer and a swappable estimation-strategy interface, shipped with 6 new tests and 223/223 passing at merge.',
      ],
      stack: ['PyTorch', 'Hugging Face', 'FastAPI', 'PostgreSQL', 'Kafka'],
    },
  ],

  education: [
    { id: 'christ', school: 'CHRIST (Deemed to be University)', short: 'CHRIST University', place: 'Bangalore', what: 'B.Tech in Computer Science & Engineering, specialising in AI/ML', date: 'July 2025 – present',
      aliases: ['christ', 'christ university', 'btech', 'b.tech', 'bachelor', 'bachelors', 'cse'] },
    { id: 'ib', school: 'Bloomingdale International School', short: 'Bloomingdale', place: 'Vijayawada', what: 'IB Diploma Programme', date: 'June 2023 – May 2025',
      aliases: ['bloomingdale', 'ib', 'international baccalaureate', 'high school', 'diploma'] },
  ],

  skills: {
    'Languages': ['Python', 'TypeScript', 'JavaScript', 'SQL', 'C'],
    'AI / ML': ['PyTorch', 'Hugging Face Transformers', 'scikit-learn', 'pgvector', 'RAG', 'LLM APIs (Groq, Gemini)'],
    'Frameworks': ['Next.js', 'React', 'FastAPI', 'Tailwind CSS', 'Prisma', 'Chrome Extensions (MV3)'],
    'Tools': ['Git', 'Kafka', 'Vitest', 'Vercel', 'Render', 'Claude Code', 'pandas', 'NumPy'],
  },

  // How people might type each skill → the canonical name used in the text above.
  skillAliases: {
    python: 'Python', py: 'Python',
    typescript: 'TypeScript', ts: 'TypeScript',
    javascript: 'JavaScript', js: 'JavaScript',
    sql: 'SQL', postgres: 'PostgreSQL', postgresql: 'PostgreSQL', psql: 'PostgreSQL',
    c: 'C',
    pytorch: 'PyTorch', torch: 'PyTorch',
    'hugging face': 'Hugging Face', huggingface: 'Hugging Face', hf: 'Hugging Face', transformers: 'Hugging Face',
    'scikit-learn': 'scikit-learn', 'scikit learn': 'scikit-learn', sklearn: 'scikit-learn', scikit: 'scikit-learn',
    pgvector: 'pgvector', 'vector database': 'pgvector', embeddings: 'pgvector', embedding: 'pgvector',
    rag: 'RAG', 'retrieval augmented generation': 'RAG', retrieval: 'RAG',
    groq: 'Groq', gemini: 'Gemini', llm: 'LLM', llms: 'LLM', openai: 'LLM',
    'next.js': 'Next.js', nextjs: 'Next.js', 'next js': 'Next.js',
    react: 'React', reactjs: 'React',
    fastapi: 'FastAPI', 'fast api': 'FastAPI',
    tailwind: 'Tailwind CSS', prisma: 'Prisma',
    'chrome extension': 'Chrome Extension (MV3)', 'chrome extensions': 'Chrome Extension (MV3)', mv3: 'Chrome Extension (MV3)',
    git: 'Git', kafka: 'Kafka', vitest: 'Vitest', testing: 'Vitest', tests: 'Vitest',
    vercel: 'Vercel', render: 'Render', 'claude code': 'Claude Code', claude: 'Claude Code',
    pandas: 'pandas', numpy: 'NumPy', mapbox: 'Mapbox',
  },
};
