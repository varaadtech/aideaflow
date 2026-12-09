const { CONCEPTS } = require('./knowledge');

const STOP = new Set(
  'a an the and or of to in on for with by from at as is are be was were it this that these those into over during whenever across per lets let can could should would will so via its their our your we they he she i you not no do does than then also about every each any all which who what when where how up down out'.split(' ')
);

const normalize = (s) => String(s || '').toLowerCase().replace(/[^\w\s/%.$-]/g, ' ').replace(/\s+/g, ' ').trim();

function stem(w) {
  return w.replace(/(ing|ers|er|ies|es|ed|s)$/i, '') || w;
}

function tokenize(text) {
  return normalize(text)
    .split(' ')
    .map((w) => w.replace(/^[.-]+|[.-]+$/g, ''))
    .filter((w) => w && w.length > 1 && !STOP.has(w))
    .map(stem);
}

/** Returns Map<conceptKey, hitCount> for a text */
function detectConcepts(text) {
  const t = ` ${normalize(text)} `;
  const hits = new Map();
  for (const [key, c] of Object.entries(CONCEPTS)) {
    let n = 0;
    for (const term of c.terms) {
      const re = new RegExp(`(^|[\\s/])${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=$|[\\s/.,%-])`, 'g');
      const m = t.match(re);
      if (m) n += m.length;
    }
    if (n) hits.set(key, n);
  }
  return hits;
}

/** Extracts quantities such as "5 hours per week", "25%", "$4,000" */
function extractQuantities(text) {
  const t = normalize(text);
  const out = { hours: [], percents: [], money: [] };
  const hr = /(\d+(?:\.\d+)?)\s*(?:hours?|hrs?)\s*(?:per|a|each|\/)\s*(day|week|month|year|sprint)/g;
  let m;
  while ((m = hr.exec(t))) out.hours.push({ value: Number(m[1]), period: m[2], text: m[0] });
  const pc = /(\d+(?:\.\d+)?)\s*%/g;
  while ((m = pc.exec(t))) out.percents.push({ value: Number(m[1]), text: m[0] });
  const mo = /\$\s?(\d[\d,]*(?:\.\d+)?)\s*(k)?/g;
  while ((m = mo.exec(t))) out.money.push({ value: Number(m[1].replace(/,/g, '')) * (m[2] ? 1000 : 1), text: m[0] });
  return out;
}

const PERIOD_PER_YEAR = { day: 230, week: 48, month: 12, year: 1, sprint: 24 };
function annualHours(q) {
  return q.hours.reduce((sum, h) => sum + h.value * (PERIOD_PER_YEAR[h.period] || 0), 0);
}

function firstSentence(s, max = 160) {
  const str = String(s || '').trim();
  const cut = str.split(/(?<=[.!?])\s/)[0] || str;
  return cut.length > max ? `${cut.slice(0, max - 1)}…` : cut;
}

// Deterministic 32-bit FNV-1a hash
function hash(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function cosine(a, b) {
  let dot = 0, na = 0, nb = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na && nb ? dot / (Math.sqrt(na) * Math.sqrt(nb)) : 0;
}

module.exports = { normalize, tokenize, detectConcepts, extractQuantities, annualHours, firstSentence, hash, cosine };
