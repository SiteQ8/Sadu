// The file for the independent assessment: what is still missing from it, when the report is due, and the sheets that make it up.
// The order follows the templates of the framework: statement of applicability (page 89), evaluation report (page 130) and exemption
// request (page 133). Pure functions, shared by the site and the MCP server.
import * as core from './core.js';

const text = (v) => typeof v === 'string' && v.trim() !== '';

// The example of evidence for a sub-domain. The third-party baseline has one example for each domain.
export function exampleOf(b, subId) {
  const ix = core.indexBundle(b);
  const s = ix.subdomains.get(subId);
  return b.assessment.proof[subId] || b.assessment.proof[s.domain];
}

/* ---------- what is left ---------- */
// Every check says how much of it is done and lists what is open, so that a page can take the reader to the first of them.
export function checks(b, input, ev = core.evaluate(b, input)) {
  const a = ev.input;
  const ix = core.indexBundle(b);
  const out = (id, all, isOpen) => { const open = all.filter(isOpen); return { id, total: all.length, done: all.length - open.length, open }; };
  const subs = ev.subdomains;
  const inside = subs.filter((s) => s.applicable);
  const applies = [...ix.controls.keys()].filter((id) => a.soa[ix.areas.get(ix.controls.get(id).area).subdomain] !== 'not_applicable');
  const ids = (list) => list.map((s) => s.id);
  return [
    out('entity', ['name', 'type', 'year'], (k) => !a.entity[k]),
    out('soa', ids(subs), (id) => !a.soa[id]),
    out('reasons', ids(subs).filter((id) => a.soa[id] === 'not_applicable'), (id) => !a.soaGround[id] || !text(a.soaNotes[id])),
    out('assessed', applies.filter((id) => a.status[id] !== 'not_applicable'), (id) => !a.status[id]),
    out('alone', applies.filter((id) => a.status[id] === 'not_applicable'), (id) => !text(a.notes[id])),
    out('evidence', applies.filter((id) => a.status[id] === 'implemented'), (id) => !core.proven(a.evidence[id])),
    out('rated', ids(inside), (id) => !a.maturity[id]),
    out('held', ids(inside.filter((s) => s.maturity >= core.FULL_FROM)), (id) => ev.subMap.get(id).held),
    out('why', ids(inside.filter((s) => s.maturity)), (id) => !text(a.why[id])),
    out('improve', ids(inside.filter((s) => s.counts.partial + s.counts.not_implemented)), (id) => !text(a.improve[id])),
  ];
}
export const isReady = (list) => list.every((c) => !c.open.length);

/* ---------- the date of the report ---------- */
// The same day a number of months later, or the last day of that month when it is shorter.
export function monthsAfter(date, months) {
  const [y, m, d] = date.split('-').map(Number);
  const last = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, last))).toISOString().slice(0, 10);
}
// Only for the companies the circular of 2026 addresses, and only when the date of the contract is known.
export function reportDue(b, entity, today) {
  const kind = b.assessment.entities.find((x) => x.id === entity.type);
  if (!kind || !kind.asked || !core.isDate(entity.contract)) return null;
  const date = monthsAfter(entity.contract, b.assessment.notice.months);
  return { date, days: Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 864e5) };
}

/* ---------- the sheets ---------- */
const VERDICT = { implemented: 'x.compliant', partial: 'x.noncompliant', not_implemented: 'x.noncompliant', not_applicable: 'status.notapplicable', unset: 'status.unset' };
const TONE = { implemented: 'met', partial: 'partial', not_implemented: 'gap', not_applicable: 'soft', unset: 'soft' };

// What a control still needs, or an empty string when nothing is missing.
function needs(state, e, note, outside) {
  if (state === 'unset') return 'x.needsState';
  if (state === 'not_implemented') return 'x.needsPlace';
  if (state === 'partial') return 'x.needsRest';
  if (state === 'not_applicable') return outside || text(note) ? '' : 'x.needsReason';
  const d = e && text(e.design), w = e && text(e.effect);
  return d && w ? '' : d ? 'x.needsEffect' : w ? 'x.needsDesign' : 'x.needsBoth';
}

export function sheets(b, input, lang, today) {
  const ev = core.evaluate(b, input);
  const a = ev.input;
  const ix = core.indexBundle(b);
  const ar = lang === 'ar';
  const t = (key, vars = {}) => Object.entries(vars).reduce((s, [k, v]) => s.replace(`{${k}}`, v), b.ui[key][ar ? 'ar' : 'en']);
  const T = (o) => (ar ? o.title_ar : o.title_en);
  const N = (o) => (ar ? o.ar : o.en);
  const base = (id) => { const x = ix.baselines.get(id); return ar ? x.short_ar : x.short_en; };
  const join = (list) => list.filter(Boolean).join(ar ? '، ' : ', ');
  const c = (v, s) => ({ v, s });
  const who = a.entity;
  const kind = b.assessment.entities.find((x) => x.id === who.type);
  const top = (name, about) => [[c(name, 'title')], [c(join([who.name, who.year]), 'quiet')], [c(about, 'quiet')], []];
  const HEAD = 4;
  const head = (keys) => keys.map((k) => c(t(k), 'head'));
  const sheet = (key, widths, keys, rows, about = `${key}Is`, height = null) => ({ key: key.replace('down.', ''), name: t(key), rtl: ar, widths, head: HEAD, height, rows: [...top(t(key), t(about)), head(keys), ...rows] });

  // Summary: who, then every domain with its figures.
  const due = reportDue(b, who, today);
  const facts = [['file.name', who.name], ['file.type', kind && N(kind)], ['file.year', who.year], ['file.assessor', who.assessor], ['file.approved', who.approved], ['file.contract', who.contract], ['file.due', due && due.date], ['x.framework', t('x.frameworkIs')], ['x.made', today]]
    .filter(([, v]) => v).map(([k, v]) => [c(t(k), 'soft'), c(v, 'bold')]);
  const figures = (x, sum) => { const [n, p, l] = sum ? ['sumNum', 'sumPct', 'sumLevel'] : ['num', 'pct', 'level']; return [c(x.share, p), c(x.provenShare, p), c(x.maturity, l), c(x.applicable, n), c(x.counts.implemented, n), c(x.counts.partial, n), c(x.counts.not_implemented, n), c(x.counts.unset, n)]; };
  const summary = {
    key: 'summary', name: t('down.summary'), rtl: ar, widths: [16, 46, 13, 15, 13, 11, 11, 11, 11, 13], head: null,
    rows: [[c(t('file.title'), 'title')], [c(t('x.by'), 'quiet')], [], ...facts, [],
      head(['x.baseline', 'register.domain', 'compliance.title', 'compliance.proven', 'maturity.average', 'x.applicable', 'status.implemented', 'status.partial', 'status.notimplemented', 'status.unset']),
      [c(t('x.whole'), 'sumText'), c('', 'sumText'), ...figures(ev.overall, true)],
      ...ev.baselines.flatMap((x) => [[c(base(x.id), 'sumText'), c('', 'sumText'), ...figures(x, true)], ...ev.domains.filter((d) => d.baseline === x.id && d.total).map((d) => [c('', 'cell'), c(`${d.ref} ${T(d)}`, 'cell'), ...figures(d)])]),
    ],
  };

  // Statement of applicability, in the columns of the bank's template.
  const soa = sheet('down.soa', [16, 12, 34, 17, 44, 15, 56, 32], ['x.baseline', 'x.domainNo', 'register.domain', 'x.subNo', 'register.subdomain', 'x.applies', 'x.reason', 'x.bank'],
    ev.subdomains.map((s) => {
      const d = ix.domains.get(s.domain); const mark = a.soa[s.id];
      const ground = b.assessment.grounds.find((g) => g.id === a.soaGround[s.id]);
      const out = mark === 'not_applicable';
      return [base(s.baseline), d.ref, T(d), s.ref, T(s), c(t(mark === 'applicable' ? 'soa.applicable' : out ? 'soa.notApplicable' : 'x.undecided'), out ? 'bold' : mark ? 'cell' : 'gap'), out ? join([ground && N(ground), a.soaNotes[s.id]]) : '', c('', 'blank')];
    }));

  // Evaluation report: the four answers the template asks of each sub-domain.
  const report = sheet('down.eval', [16, 34, 17, 40, 12, 12, 46, 46], ['x.baseline', 'register.domain', 'x.subNo', 'register.subdomain', 'compliance.title', 'maturity.title', 'eval.why', 'eval.improve'],
    ev.subdomains.map((s) => {
      const lead = [base(s.baseline), T(ix.domains.get(s.domain)), s.ref, T(s)];
      if (!s.applicable) return [...lead, c(t('status.notapplicable'), 'soft'), c('', 'soft'), c(s.soa ? t('eval.outside') : '', 'soft'), ''];
      const held = s.held ? join([t('x.heldNote', { n: s.maturity }), t('maturity.held', { n: s.counted })]) : '';
      return [...lead, c(s.share, 'pct'), c(s.counted, 'num'), join([a.why[s.id], held]), a.improve[s.id] || ''];
    }));

  // Every control with its evidence, and what still needs work.
  const refs = (areaId, f) => (ix.crosswalk.get(areaId)[f] || []).join(ar ? '، ' : ', ');
  const every = [...ix.controls.values()].map((x) => {
    const area = ix.areas.get(x.area); const sub = ix.subdomains.get(area.subdomain);
    const state = ev.effective[x.id] || 'unset'; const outside = a.soa[sub.id] === 'not_applicable';
    return { x, area, sub, state, e: a.evidence[x.id] || {}, note: a.notes[x.id] || '', need: needs(state, a.evidence[x.id], a.notes[x.id], outside) };
  });
  const label = (s) => t(`status.${s.replace('_', '')}`);
  const controls = sheet('down.controls', [12, 8, 15, 34, 34, 15, 17, 38, 38, 20, 34, 20, 16, 14], ['x.no', 'x.page', 'x.baseline', 'register.subdomain', 'register.area', 'x.state', 'x.verdict', 'ev.design', 'ev.effect', 'ev.owner', 'note.add', 'cw.iso', 'cw.pci', 'cw.swift'],
    every.map(({ x, area, sub, state, e, note }) => [c(x.ref, 'bold'), c(x.page, 'num'), base(x.baseline), `${sub.ref} ${T(sub)}`, T(area), c(label(state), TONE[state]), t(VERDICT[state]), e.design || '', e.effect || '', e.owner || '', note, refs(area.id, 'iso'), refs(area.id, 'pci'), refs(area.id, 'swift')]));
  const left = every.filter((r) => r.need);
  const open = sheet('down.open', [12, 8, 15, 38, 38, 17, 34, 22, 40], ['x.no', 'x.page', 'x.baseline', 'register.subdomain', 'register.area', 'x.state', 'x.missing', 'ev.owner', 'note.add'],
    left.map(({ x, area, sub, state, e, note, need }) => [c(x.ref, 'bold'), c(x.page, 'num'), base(x.baseline), `${sub.ref} ${T(sub)}`, T(area), c(label(state), TONE[state]), t(need), e.owner || '', note]));

  // Requests for an exemption, one line each, with the columns of the template left to fill.
  const asked = every.filter((r) => r.e.exempt && ['partial', 'not_implemented'].includes(r.state));
  const BLANK = ['x.length', 'x.what', 'x.because', 'x.risk', 'x.impact', 'x.affected', 'x.rating', 'x.instead', 'x.when', 'x.until'];
  const exempt = sheet('down.exempt', [15, 30, 34, 34, 12, 14, 34, 34, 34, 28, 28, 12, 34, 16, 16], ['x.baseline', 'register.domain', 'register.subdomain', 'register.area', 'x.no', ...BLANK],
    asked.map(({ x, area, sub }) => [base(x.baseline), T(ix.domains.get(sub.domain)), `${sub.ref} ${T(sub)}`, T(area), c(x.ref, 'bold'), ...BLANK.map(() => c('', 'blank'))]), 'x.exemptIs', 60);

  return [summary, soa, report, controls, ...(left.length ? [open] : []), ...(asked.length ? [exempt] : [])];
}

// A name a file system takes in either language.
export function fileName(b, input, lang, today) {
  const name = String((input.entity || {}).name || '').replace(/[^\p{L}\p{N} _-]/gu, '').trim().replace(/\s+/g, '-').slice(0, 60);
  return `${[lang === 'ar' ? 'ملف-التقييم' : 'assessment-file', name, today].filter(Boolean).join('-')}.xlsx`;
}
