// Sadu engine. Pure functions over the data bundle shared by the site and the MCP server. No DOM.

export const SCHEMA = 'sadu/1';
export const STATUSES = ['implemented', 'partial', 'not_implemented', 'not_applicable'];
export const MATURITY = [1, 2, 3, 4, 5];
export const SOA = ['applicable', 'not_applicable'];
export const GROUNDS = ['service', 'group', 'law'];
export const ENTITY_DATES = ['approved', 'contract'];
export const FRAMEWORKS = ['iso', 'pci', 'swift'];
// From this level up, the framework asks for every applicable control of the sub-domain to be in place (chapter 3, section 5.2.2).
export const FULL_FROM = 3;

// A share as a whole percentage. 100 is kept for the last control, and 0 for none at all.
export function whole(share) {
  if (share == null) return null;
  if (share > 0 && share < 0.01) return 1;
  if (share < 1 && share > 0.99) return 99;
  return Math.round(share * 100);
}

export function arabicFold(s) {
  return String(s || '')
    .replace(/[\u064B-\u0652\u0670]/g, '')
    .replace(/[\u0622\u0623\u0625\u0671]/g, '\u0627')
    .replace(/\u0629/g, '\u0647')
    .replace(/[\u0649]/g, '\u064A')
    .replace(/\u0640/g, '')
    .toLowerCase()
    .trim();
}

// Accepts "crb:4.1.1", "4.1.1" (crb default), "orb 3.1.1", "tprm:10.1.1" and returns the canonical area or sub-domain id.
export function normalizeRef(s) {
  const t = String(s || '').trim().toLowerCase().replace(/\s+/g, ':');
  const m = t.match(/^(crb|orb|tprm)[:\-]?(\d+(?:\.\d+)*)$/);
  if (m) return `${m[1]}:${m[2]}`;
  const n = t.match(/^(\d+(?:\.\d+)*)$/);
  if (n) return `crb:${n[1]}`;
  return t;
}

const cache = new WeakMap();

export function indexBundle(b) {
  if (cache.has(b)) return cache.get(b);
  const corf = b.corf;
  const baselines = new Map(corf.baselines.map((x) => [x.id, x]));
  const domains = new Map(corf.domains.map((x) => [x.id, x]));
  const subdomains = new Map(corf.subdomains.map((x) => [x.id, x]));
  const areas = new Map(corf.areas.map((x) => [x.id, x]));
  const controls = new Map();
  const areasBySub = new Map();
  const subsByDomain = new Map();
  const domainsByBaseline = new Map();
  for (const a of corf.areas) {
    for (const c of a.controls) controls.set(`${a.baseline}:${c.id}`, { id: `${a.baseline}:${c.id}`, ref: c.id, page: c.page, area: a.id, baseline: a.baseline });
    if (!areasBySub.has(a.subdomain)) areasBySub.set(a.subdomain, []);
    areasBySub.get(a.subdomain).push(a);
  }
  for (const s of corf.subdomains) {
    if (!subsByDomain.has(s.domain)) subsByDomain.set(s.domain, []);
    subsByDomain.get(s.domain).push(s);
  }
  for (const d of corf.domains) {
    if (!domainsByBaseline.has(d.baseline)) domainsByBaseline.set(d.baseline, []);
    domainsByBaseline.get(d.baseline).push(d);
  }
  const iso = new Map(b.iso.controls.map((x) => [x.id, x]));
  const pciReq = new Map(b.pci.requirements.map((x) => [x.id, x]));
  const pciGroup = new Map(b.pci.groups.map((x) => [x.id, x]));
  const swift = new Map(b.swift.controls.map((x) => [x.id, x]));
  const crosswalk = new Map(Object.entries(b.crosswalk.map));
  // reverse index: framework ref -> area ids
  const reverse = { iso: new Map(), pci: new Map(), swift: new Map() };
  for (const [areaId, m] of crosswalk) {
    for (const f of FRAMEWORKS) for (const ref of m[f] || []) {
      if (!reverse[f].has(ref)) reverse[f].set(ref, []);
      reverse[f].get(ref).push(areaId);
    }
  }
  const ix = { baselines, domains, subdomains, areas, controls, areasBySub, subsByDomain, domainsByBaseline, iso, pciReq, pciGroup, swift, crosswalk, reverse };
  cache.set(b, ix);
  return ix;
}

export function controlsOfArea(b, areaId) {
  const a = indexBundle(b).areas.get(areaId);
  return a ? a.controls.map((c) => `${a.baseline}:${c.id}`) : [];
}
export function controlsOfSub(b, subId) {
  const ix = indexBundle(b);
  return (ix.areasBySub.get(subId) || []).flatMap((a) => controlsOfArea(b, a.id));
}
export function controlsOfDomain(b, domId) {
  const ix = indexBundle(b);
  return (ix.subsByDomain.get(domId) || []).flatMap((s) => controlsOfSub(b, s.id));
}
export function controlsOfBaseline(b, bid) {
  const ix = indexBundle(b);
  return (ix.domainsByBaseline.get(bid) || []).flatMap((d) => controlsOfDomain(b, d.id));
}
export function allControls(b) {
  return [...indexBundle(b).controls.keys()];
}

export function emptyAssessment() {
  return { schema: SCHEMA, status: {}, notes: {}, maturity: {}, soa: {}, soaNotes: {}, soaGround: {}, evidence: {}, why: {}, improve: {}, entity: {}, services: {} };
}

export function isDate(v) {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

// Keep only known ids and valid values. Drop everything else.
export function validateAssessment(b, input) {
  const ix = indexBundle(b);
  const out = emptyAssessment();
  const src = input || {};
  for (const [id, v] of Object.entries(src.status || {})) if (ix.controls.has(id) && STATUSES.includes(v)) out.status[id] = v;
  for (const [id, v] of Object.entries(src.notes || {})) if (ix.controls.has(id) && typeof v === 'string' && v.trim()) out.notes[id] = v.slice(0, 2000);
  for (const [id, v] of Object.entries(src.maturity || {})) { const n = Number(v); if (ix.subdomains.has(id) && MATURITY.includes(n)) out.maturity[id] = n; }
  for (const [id, v] of Object.entries(src.soa || {})) if (ix.subdomains.has(id) && SOA.includes(v)) out.soa[id] = v;
  for (const key of ['soaNotes', 'why', 'improve']) {
    for (const [id, v] of Object.entries(src[key] || {})) if (ix.subdomains.has(id) && typeof v === 'string' && v.trim()) out[key][id] = v.slice(0, 2000);
  }
  for (const [id, v] of Object.entries(src.soaGround || {})) if (ix.subdomains.has(id) && GROUNDS.includes(v)) out.soaGround[id] = v;
  for (const [id, v] of Object.entries(src.evidence || {})) {
    if (!ix.controls.has(id) || !v || typeof v !== 'object') continue;
    const e = {};
    for (const k of ['design', 'effect', 'owner']) if (typeof v[k] === 'string' && v[k].trim()) e[k] = v[k].slice(0, 1000);
    if (v.exempt === true) e.exempt = true;
    if (Object.keys(e).length) out.evidence[id] = e;
  }
  const who = src.entity || {};
  for (const k of ['name', 'assessor']) if (typeof who[k] === 'string' && who[k].trim()) out.entity[k] = who[k].slice(0, 200);
  if (b.assessment.entities.some((x) => x.id === who.type)) out.entity.type = who.type;
  if (/^20\d{2}$/.test(String(who.year || ''))) out.entity.year = String(who.year);
  for (const k of ENTITY_DATES) if (isDate(who[k])) out.entity[k] = who[k];
  for (const q of b.assessment.questions) { const v = (src.services || {})[q.id]; if (v === 'yes' || v === 'no') out.services[q.id] = v; }
  return out;
}

// A control has its evidence when both tests of the framework can be answered: how it is designed, and that it works.
export const proven = (e) => Boolean(e && e.design && e.design.trim() && e.effect && e.effect.trim());

// Compliance as the framework counts it (chapter 3, section 5.2.1): a control is in place or it is not. One that is only partly
// in place does not count, and neither does one not assessed yet. What does not apply is left out.
export function rollup(ids, status, evidence = {}) {
  const counts = { implemented: 0, partial: 0, not_implemented: 0, not_applicable: 0, unset: 0 };
  let withProof = 0;
  for (const id of ids) {
    const s = status[id] || 'unset';
    counts[s] += 1;
    if (s === 'implemented' && proven(evidence[id])) withProof += 1;
  }
  const applicable = ids.length - counts.not_applicable;
  const share = applicable ? counts.implemented / applicable : null;
  const provenShare = applicable ? withProof / applicable : null;
  return { total: ids.length, assessed: ids.length - counts.unset, applicable, counts, proven: withProof, share, provenShare, compliance: whole(share), provenCompliance: whole(provenShare) };
}

const mean = (list) => (list.length ? list.reduce((a, v) => a + v, 0) / list.length : null);
const oneDecimal = (v) => (v == null ? null : Math.round(v * 10) / 10);

// Full evaluation. A domain pools the controls of its sub-domains, and a baseline and the whole take the average of their domains.
// Maturity is averaged over the sub-domains of a domain, then over the domains.
export function evaluate(b, input) {
  const clean = validateAssessment(b, input);
  const ix = indexBundle(b);
  // Controls under a sub-domain excluded in the statement of applicability count as not applicable.
  const st = { ...clean.status };
  for (const [subId, mark] of Object.entries(clean.soa)) if (mark === 'not_applicable') for (const id of controlsOfSub(b, subId)) st[id] = 'not_applicable';
  const roll = (ids) => rollup(ids, st, clean.evidence);
  const names = (x) => ({ title_en: x.title_en, title_ar: x.title_ar });
  const subdomains = b.corf.subdomains.map((s) => {
    const r = roll(controlsOfSub(b, s.id));
    const level = r.applicable ? clean.maturity[s.id] || null : null;
    const held = Boolean(level && level >= FULL_FROM && r.share < 1);
    return { id: s.id, ref: s.ref, baseline: s.baseline, domain: s.domain, page: s.page, ...names(s), maturity: level, counted: held ? FULL_FROM - 1 : level, held, soa: clean.soa[s.id] || null, ...r };
  });
  const subMap = new Map(subdomains.map((s) => [s.id, s]));
  const domains = b.corf.domains.map((d) => {
    const level = mean((ix.subsByDomain.get(d.id) || []).map((s) => subMap.get(s.id).counted).filter(Boolean));
    return { id: d.id, ref: d.ref, baseline: d.baseline, ...names(d), level, maturity: oneDecimal(level), ...roll(controlsOfDomain(b, d.id)) };
  });
  // The figures of several domains: the counts add up, and the percentages and the levels are averaged.
  const together = (list, ids) => {
    const r = roll(ids);
    const share = mean(list.map((d) => d.share).filter((v) => v != null));
    const provenShare = mean(list.map((d) => d.provenShare).filter((v) => v != null));
    return { ...r, share, provenShare, compliance: whole(share), provenCompliance: whole(provenShare), maturity: oneDecimal(mean(list.map((d) => d.level).filter((v) => v != null))) };
  };
  const baselines = b.corf.baselines.map((x) => ({ id: x.id, ...names(x), ...together(domains.filter((d) => d.baseline === x.id), controlsOfBaseline(b, x.id)) }));
  const areas = b.corf.areas.map((a) => ({ id: a.id, ref: a.ref, baseline: a.baseline, subdomain: a.subdomain, ...names(a), ...roll(controlsOfArea(b, a.id)) }));
  const all = allControls(b);
  const overall = together(domains, all);
  const soa = { applicable: 0, not_applicable: 0, unset: 0 };
  for (const s of b.corf.subdomains) soa[clean.soa[s.id] || 'unset'] += 1;
  const short = (a) => a.counts.not_implemented + a.counts.partial;
  const gaps = areas.filter((a) => short(a) > 0).map((a) => ({ ...a, open: short(a) })).sort((x, y) => y.open - x.open || y.counts.not_implemented - x.counts.not_implemented || x.id.localeCompare(y.id));
  return { schema: SCHEMA, overall, baselines, domains, subdomains, areas, gaps, soa, subMap, total: all.length, effective: st, input: clean };
}

// Search areas by id, title or summary in both languages.
export function searchAreas(b, query, opts = {}) {
  const q = String(query || '').trim();
  if (!q) return [];
  const nq = q.toLowerCase();
  const fq = arabicFold(q);
  const limit = opts.limit || 50;
  const baseline = opts.baseline || null;
  const out = [];
  for (const a of b.corf.areas) {
    if (baseline && a.baseline !== baseline) continue;
    const hay = [a.ref, a.id, a.title_en, a.summary_en].filter(Boolean).join(' ').toLowerCase();
    const hayAr = arabicFold([a.title_ar, a.summary_ar].filter(Boolean).join(' '));
    if (hay.includes(nq) || hayAr.includes(fq)) out.push(a);
    if (out.length >= limit) break;
  }
  return out;
}

export function crosswalkOf(b, areaId) {
  const ix = indexBundle(b);
  const id = normalizeRef(areaId);
  const m = ix.crosswalk.get(id);
  if (!m) return null;
  return {
    area: id,
    iso: (m.iso || []).map((r) => ix.iso.get(r)).filter(Boolean),
    pci: (m.pci || []).map((r) => ix.pciGroup.get(r)).filter(Boolean),
    swift: (m.swift || []).map((r) => ix.swift.get(r)).filter(Boolean),
  };
}

// Reverse lookup: a framework reference -> the CORF areas mapped to it, plus what the other frameworks say about those areas (derived).
export function reverseLookup(b, framework, ref) {
  const ix = indexBundle(b);
  if (!FRAMEWORKS.includes(framework)) return null;
  const key = String(ref || '').trim();
  const areaIds = ix.reverse[framework].get(key) || ix.reverse[framework].get(key.toUpperCase()) || [];
  const areas = areaIds.map((id) => ix.areas.get(id)).filter(Boolean);
  const derived = { iso: new Set(), pci: new Set(), swift: new Set() };
  for (const id of areaIds) {
    const m = ix.crosswalk.get(id) || {};
    for (const f of FRAMEWORKS) if (f !== framework) for (const r of m[f] || []) derived[f].add(r);
  }
  return {
    framework, ref: key, areas,
    derived: {
      iso: [...derived.iso].sort(),
      pci: [...derived.pci].sort((x, y) => x.localeCompare(y, undefined, { numeric: true })),
      swift: [...derived.swift].sort((x, y) => x.localeCompare(y, undefined, { numeric: true })),
    },
  };
}

export function referenceLabel(b, framework, ref) {
  const ix = indexBundle(b);
  if (framework === 'iso') return ix.iso.get(ref) || null;
  if (framework === 'pci') return ix.pciGroup.get(ref) || ix.pciReq.get(ref) || null;
  if (framework === 'swift') return ix.swift.get(ref) || null;
  return null;
}
