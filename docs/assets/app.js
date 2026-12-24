// Sadu web app. Renders the CORF register and the surrounding tabs from bundle.json.
// All state lives in the browser; nothing is sent anywhere.
import * as core from './core.js';
import * as file from './assessment.js';
import { buildXlsx, browserDeflate } from './xlsx.js';

const LS_KEY = 'sadu:v1';
const LANG_KEY = 'sadu:lang';
const THEME_KEY = 'sadu:theme';

const html = document.documentElement;
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const ICON_MOON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
const ICON_SUN = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6 19 19M19 5l-1.4 1.4M6.4 17.6 5 19"/></svg>';

let BUNDLE = null;
let IX = null;
let EV = null;
const state = {
  lang: 'ar',
  theme: null,
  tab: 'register',
  a: core.emptyAssessment(),
  baseline: 'crb',
  filter: 'all',
  q: '',
  proofOpen: new Set(),
  evalBase: 'crb',
  cw: { framework: 'iso', ref: 'A.5.19', baseline: 'crb' },
  fw: 'iso',
};

/* ---------- persistence ---------- */
function loadState() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) state.a = { ...core.emptyAssessment(), ...JSON.parse(raw) };
  } catch { /* ignore */ }
  try { const l = localStorage.getItem(LANG_KEY); if (l === 'ar' || l === 'en') state.lang = l; } catch { /* ignore */ }
  try { const th = localStorage.getItem(THEME_KEY); if (th === 'light' || th === 'dark') state.theme = th; } catch { /* ignore */ }
}
function persisted() {
  return Object.fromEntries(Object.keys(core.emptyAssessment()).map((k) => [k, k === 'schema' ? core.SCHEMA : state.a[k]]));
}
function saveAssessment() {
  try { localStorage.setItem(LS_KEY, JSON.stringify(persisted())); } catch { /* ignore */ }
}
function reevaluate() { EV = core.evaluate(BUNDLE, state.a); }

/* ---------- i18n ---------- */
function t(key, vars) {
  const row = BUNDLE.ui[key];
  let s = row ? (row[state.lang] ?? row.en) : key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, v);
  return s;
}
const other = () => (state.lang === 'ar' ? 'en' : 'ar');
const T = (o) => (state.lang === 'ar' ? o.title_ar : o.title_en) || o.title_en;
const N = (o) => (state.lang === 'ar' ? o.ar : o.en) || o.en;
const S = (o) => (state.lang === 'ar' ? o.summary_ar : o.summary_en);
const D = (o) => (state.lang === 'ar' ? o.desc_ar : o.desc_en);
const short = (b) => { const x = IX.baselines.get(b.id) || b; return (state.lang === 'ar' ? x.short_ar : x.short_en) || x.title_en; };
const pct = (v) => (v == null ? '-' : v + '%');
// Two numbers that belong together are joined by a word, so they read the right way in either direction.
const frac = (a, b) => t('of', { a, b });
// Two labels side by side, with the comma of the language.
const pair = (a, b) => a + (b ? (state.lang === 'ar' ? '، ' : ', ') + b : '');
// The word after a number of controls: Arabic takes the plural from 3 to 10, then the singular.
function controls(n) {
  if (state.lang !== 'ar') return n === 1 ? 'control' : 'controls';
  const r = n % 100;
  if (r >= 3 && r <= 10) return 'ضوابط';
  return r > 10 ? 'ضابطا' : 'ضابط';
}
// A control area is named by its baseline and its number, because the three baselines number their areas alike.
const areaRef = (a) => `${short(IX.baselines.get(a.baseline))} ${a.ref}`;
function matches(n) {
  if (n === 1) return t('fw.match.one');
  if (n === 2) return t('fw.match.two');
  return t(n % 100 >= 3 && n % 100 <= 10 ? 'fw.match.few' : 'fw.match.many', { n });
}
const narrow = () => window.matchMedia && window.matchMedia('(max-width: 900px)').matches;
// A date as people write it, and today by the clock of the visitor.
const dateText = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString(state.lang === 'ar' ? 'ar-KW-u-nu-latn' : 'en-GB', { year: 'numeric', month: 'long', day: 'numeric' });
function today() { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); }
function daysLeft(n) {
  if (n <= 0) return t(n ? 'file.duePast' : 'file.dueToday');
  if (n < 3) return t(n === 1 ? 'file.dueOne' : 'file.dueTwo');
  return t(n % 100 >= 3 && n % 100 <= 10 ? 'file.dueFew' : 'file.dueLeft', { n });
}

function effectiveDark() {
  if (state.theme === 'dark') return true;
  if (state.theme === 'light') return false;
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
}
function applyTheme() {
  if (state.theme) html.setAttribute('data-theme', state.theme); else html.removeAttribute('data-theme');
  const btn = $('#theme-toggle');
  const dark = effectiveDark();
  btn.innerHTML = dark ? ICON_SUN : ICON_MOON;
  btn.setAttribute('aria-label', dark ? t('theme.toLight') : t('theme.toDark'));
  btn.setAttribute('title', dark ? t('theme.toLight') : t('theme.toDark'));
}
function applyChrome() {
  html.setAttribute('lang', state.lang);
  html.setAttribute('dir', state.lang === 'ar' ? 'rtl' : 'ltr');
  const p = BUNDLE.project;
  document.title = state.lang === 'ar'
    ? 'سدو | سجل عمل لإطار المرونة السيبرانية والتشغيلية الصادر عن بنك الكويت المركزي'
    : 'Sadu | A working register for the CBK Cyber and Operational Resilience Framework';
  $('#app-name').textContent = BUNDLE.ui['app.title'][state.lang];
  $('#alt-name').textContent = BUNDLE.ui['app.title'][other()];
  $('#alt-name').setAttribute('lang', other());
  $('#tagline').textContent = t('app.tagline');
  $('#source-line').textContent = t('mast.source');
  $('#skip').textContent = t('skip');
  const lang = $('#lang-toggle');
  lang.textContent = t('lang.switch');
  lang.setAttribute('lang', other());
  lang.setAttribute('aria-label', t('lang.switchLabel'));
  $('#tabs').setAttribute('aria-label', t('tabs.label'));
  $('#tabbar').setAttribute('aria-label', t('tabs.label'));
  $('#reg-title').textContent = t('tab.register');
  $$('#tabs [role="tab"]').forEach((b) => { b.textContent = t('tab.' + b.dataset.tab); });
  $('#footer-license').textContent = t('footer.license');
  const code = $('#footer-code');
  code.textContent = t('about.code');
  code.href = `https://github.com/${p.owner}/${p.repo}`;
  code.setAttribute('target', '_blank'); code.setAttribute('rel', 'noopener');
  $('#footer-ver').textContent = t('footer.version', { v: p.version });
  applyTheme();
}

/* ---------- helpers ---------- */
const domainsOf = (bid) => IX.domainsByBaseline.get(bid) || [];
const subsOf = (domId) => IX.subsByDomain.get(domId) || [];
const areasOf = (subId) => IX.areasBySub.get(subId) || [];
const ctlId = (a, c) => `${a.baseline}:${c.id}`;
const statusOf = (id) => state.a.status[id] || '';
const excluded = (subId) => state.a.soa[subId] === 'not_applicable';
function matchesFilter(id, subId) {
  const st = statusOf(id);
  if (state.filter !== 'all' && excluded(subId)) return false;
  switch (state.filter) {
    case 'proof': return st === 'implemented' && !core.proven(state.a.evidence[id]);
    case 'implemented': return st === 'implemented';
    case 'partial': return st === 'partial';
    case 'gap': return st === 'not_implemented';
    case 'na': return st === 'not_applicable';
    case 'unset': return st === '';
    default: return true;
  }
}
function visibleAreas() {
  const q = state.q.trim();
  const hits = q ? new Set(core.searchAreas(BUNDLE, q, { limit: 1000, baseline: state.baseline }).map((a) => a.id)) : null;
  const out = new Set();
  for (const a of BUNDLE.corf.areas) {
    if (a.baseline !== state.baseline) continue;
    if (hits && !hits.has(a.id)) continue;
    if (state.filter !== 'all' && !a.controls.some((c) => matchesFilter(ctlId(a, c), a.subdomain))) continue;
    out.add(a.id);
  }
  return out;
}

/* ---------- register ---------- */
function bar(label, r, cls = '') {
  return `<div class="bar ${cls}"><span>${esc(label)}</span><div class="track" aria-hidden="true"><i data-w="${r.compliance || 0}"></i></div><span class="pv ${r.compliance == null ? 'na' : ''}">${pct(r.compliance)}</span></div>`;
}
// The fill spans its track and is clipped to the value, so a change is one GPU-side clip, never a layout pass.
function setWidths(root) {
  const rtl = html.getAttribute('dir') === 'rtl';
  $$('[data-w]', root).forEach((el) => {
    const rest = Math.max(0, 100 - Number(el.dataset.w));
    el.style.clipPath = rtl ? `inset(0 0 0 ${rest}%)` : `inset(0 ${rest}% 0 0)`;
  });
}
function cell(label, value, extra = '', cls = '') {
  return `<div class="cell"><span class="k">${esc(label)}</span><span class="v ${cls}">${value}</span>${extra ? `<span class="sub">${esc(extra)}</span>` : ''}</div>`;
}
function renderSummary() {
  const o = EV.overall;
  const doms = EV.domains.filter((d) => d.baseline === state.baseline && d.total);
  const el = $('#summary');
  el.innerHTML =
    `<div class="ledger">`
    + `<div class="ledger-cells">`
    + cell(t('compliance.overall'), o.assessed ? pct(o.compliance) : esc(t('status.unset')), o.assessed ? t('compliance.of', { a: o.counts.implemented, b: o.applicable }) : '', o.assessed ? 'lead' : 'na')
    + cell(t('maturity.average'), o.maturity == null ? esc(t('maturity.unset')) : String(o.maturity), o.maturity == null ? '' : t('maturity.' + Math.floor(o.maturity)), o.maturity == null ? 'na' : '')
    + cell(t('col.assessed'), frac(o.assessed, EV.total), controls(EV.total))
    + cell(t('tab.soa'), EV.soa.applicable, t('soa.pair', { n: EV.soa.not_applicable }))
    + `</div>`
    + (narrow() ? `<details class="ledger-more"><summary>${esc(t('compliance.more'))}</summary>` : `<div class="ledger-more">`)
    + `<div class="bars baselines"><h3>${esc(t('compliance.byBaseline'))}</h3><div class="rows">` + EV.baselines.map((b) => bar(short(b), b, 'base' + (b.id === state.baseline ? '' : ' off'))).join('') + `</div></div>`
    + `<div class="bars domains"><h3>${esc(t('compliance.byDomain.' + state.baseline))}</h3><div class="rows">` + doms.map((d) => bar(`${d.ref} ${T(d)}`, d)).join('') + `</div></div>`
    + (narrow() ? `</details></div>` : `</div></div>`);
  setWidths(el);
  renderMini();
}
// The figure beside the tabs, kept in step with every one of them.
function renderMini() {
  const o = EV.overall;
  const mini = $('#mini');
  mini.innerHTML = `<div class="mini-bar track" aria-hidden="true"><i data-w="${o.compliance || 0}"></i></div><span class="mini-v">${o.assessed ? pct(o.compliance) : '-'}</span><span>${esc(t('compliance.title'))}</span>`;
  setWidths(mini);
}
function renderIndex() {
  const vis = visibleAreas();
  const el = $('#dindex');
  el.innerHTML =
    `<div class="bswitch" role="group" aria-label="${esc(t('register.baseline'))}">`
    + BUNDLE.corf.baselines.map((b) => `<button type="button" data-act="baseline" data-b="${b.id}" aria-pressed="${b.id === state.baseline}" title="${esc(T(b))}">${esc(short(b))}</button>`).join('')
    + `</div><div class="dlist">`
    + domainsOf(state.baseline).map((d) => {
      const n = subsOf(d.id).flatMap((s) => areasOf(s.id)).filter((a) => vis.has(a.id)).length;
      const label = `<span>${esc(d.ref)} ${esc(T(d))}</span><span class="cnt">${n}</span>`;
      // Two domains of the operational baseline hold no controls of their own, so there is nothing to scroll to.
      if (!subsOf(d.id).length) return `<p>${label}</p>`;
      return `<a href="#dom-${esc(d.id.replace(':', '-'))}" data-dom="${esc(d.id.replace(':', '-'))}">${label}</a>`;
    }).join('') + `</div>`;
}
function statusButtons(id, disabled) {
  const st = statusOf(id);
  return `<div class="statuses" role="group" aria-label="${esc(`${t('register.control')} ${IX.controls.get(id).ref}`)}">`
    + core.STATUSES.map((s) => `<button type="button" class="st-btn" data-act="status" data-id="${esc(id)}" data-st="${s}" aria-pressed="${st === s}" ${disabled ? 'disabled' : ''}>${esc(t('status.' + s.replace('_', '')))}</button>`).join('')
    + `</div>`;
}
// What the button beside a control says: an implemented one either has its evidence or still lacks it.
function proofState(id) {
  const e = state.a.evidence[id] || {};
  if (statusOf(id) === 'implemented') return core.proven(e) ? ['ev.done', 'done'] : ['ev.missing', 'missing'];
  return ['ev.open', state.a.notes[id] || Object.keys(e).length ? 'has' : ''];
}
function proofPanel(a, c) {
  const id = ctlId(a, c);
  const st = statusOf(id);
  const e = state.a.evidence[id] || {};
  const ex = file.exampleOf(BUNDLE, a.subdomain);
  const field = (k, hint) => `<label class="field"><span>${esc(t('ev.' + k))}</span><input type="text" data-act="ev" data-k="${k}" data-id="${esc(id)}" value="${esc(e[k] || '')}" placeholder="${esc(hint)}" autocomplete="off"></label>`;
  const note = `<label class="field"><span>${esc(t('note.add'))}</span><textarea data-act="note" data-id="${esc(id)}" placeholder="${esc(t(st === 'not_applicable' ? 'note.na' : 'note.placeholder'))}">${esc(state.a.notes[id] || '')}</textarea></label>`;
  if (st === 'not_applicable') return `<div class="proof one">${note}</div>`;
  return `<div class="proof">${field('design', t('ev.for', { x: N(ex.design) }))}${field('effect', t('ev.for', { x: N(ex.effect) }))}${field('owner', '')}${note}`
    + (st === 'partial' || st === 'not_implemented' ? `<label class="tick wide"><input type="checkbox" data-act="exempt" data-id="${esc(id)}" ${e.exempt ? 'checked' : ''}><span>${esc(t('ev.exempt'))}</span></label>` : '')
    + `</div>`;
}
function controlRow(a, c, disabled) {
  const id = ctlId(a, c);
  const st = statusOf(id);
  const open = state.proofOpen.has(id) && !disabled;
  const [label, cls] = proofState(id);
  return `<div class="ctrl ${st ? 's-' + st : ''}" data-ctrl="${esc(id)}">`
    + `<span class="ctrl-id">${esc(c.id)}</span><span class="ctrl-page">${esc(t('register.p', { p: c.page }))}</span>`
    + statusButtons(id, disabled)
    + (disabled ? '' : `<button type="button" class="note-toggle ${cls}" data-act="proof-toggle" data-id="${esc(id)}" aria-expanded="${open}" aria-label="${esc(pair(t(label), `${t('register.control')} ${c.id}`))}">${esc(t(label))}</button>`)
    + (open ? proofPanel(a, c) : '')
    + `</div>`;
}
// The words on the button follow the typing, and nothing else in the row moves.
function refreshToggle(id) {
  const btn = $(`.note-toggle[data-id="${CSS.escape(id)}"]`);
  if (!btn) return;
  const [label, cls] = proofState(id);
  btn.className = `note-toggle ${cls}`;
  btn.textContent = t(label);
  btn.setAttribute('aria-label', pair(t(label), `${t('register.control')} ${IX.controls.get(id).ref}`));
}
function controlOf(id) {
  const a = IX.areas.get(IX.controls.get(id).area);
  return [a, a.controls.find((c) => ctlId(a, c) === id)];
}
function chips(areaId) {
  const cw = core.crosswalkOf(BUNDLE, areaId);
  if (!cw) return '';
  const mk = (list, cls, pre) => list.map((x) => `<span class="chip ${cls} ${x.mandatory === false ? 'adv' : ''}" title="${esc(N(x))}">${pre}${esc(x.id)}</span>`).join('');
  const out = mk(cw.iso, 'iso', 'ISO ') + mk(cw.pci, 'pci', 'PCI ') + mk(cw.swift, 'swift', 'SWIFT ');
  return out ? `<div class="chips">${out}</div>` : '';
}
function areaCard(a) {
  const disabled = excluded(a.subdomain);
  const ctrls = a.controls.filter((c) => matchesFilter(ctlId(a, c), a.subdomain));
  return `<article class="area" id="area-${esc(a.id.replace(':', '-'))}">`
    + `<div class="area-top"><span class="area-id">${esc(a.ref)}</span><span class="area-title">${esc(T(a))}</span><span class="area-page">${esc(t('register.page', { p: a.page }))}</span></div>`
    + `<p class="area-sum">${esc(S(a))}</p>`
    + chips(a.id)
    + `<div class="ctrls">${ctrls.map((c) => controlRow(a, c, disabled)).join('')}</div>`
    + `</article>`;
}
function levelSelect(s, id = '') {
  const mat = String(state.a.maturity[s.id] || '');
  return `<select data-act="maturity" data-id="${esc(s.id)}" ${id ? `id="${id}"` : ''} title="${esc(t('maturity.hint'))}"><option value="">${esc(t('maturity.unset'))}</option>${core.MATURITY.map((m) => `<option value="${m}" ${mat === String(m) ? 'selected' : ''}>${m} ${esc(t('maturity.' + m))}</option>`).join('')}</select>`;
}
// The framework keeps level 3 for a sub-domain whose controls are all in place, so a higher choice waits.
function heldNote(s) {
  const ev = EV.subMap.get(s.id);
  return `<span class="held" data-held="${esc(s.id)}" title="${esc(t('maturity.heldWhy', { n: core.FULL_FROM }))}" ${ev.held ? '' : 'hidden'}>${esc(t('maturity.held', { n: core.FULL_FROM - 1 }))}</span>`;
}
function refreshHeld() {
  $$('[data-held]').forEach((el) => { el.hidden = !EV.subMap.get(el.dataset.held).held; });
}
function subBlock(s, vis) {
  const areas = areasOf(s.id).filter((a) => vis.has(a.id));
  if (!areas.length) return '';
  const soa = state.a.soa[s.id] || '';
  return `<div class="sub ${excluded(s.id) ? 'excluded' : ''}" id="sub-${esc(s.id.replace(':', '-'))}">`
    + `<div class="sub-head"><span class="scode">${esc(s.ref)}</span><h4>${esc(T(s))}</h4><span class="spage">${esc(t('register.page', { p: s.page }))}</span>`
    + `<div class="sub-tools">`
    + (excluded(s.id) ? '' : `<label>${esc(t('maturity.title'))}${levelSelect(s)}</label>`)
    + `<div class="seg" role="group" aria-label="${esc(t('tab.soa'))}"><button type="button" class="seg-btn" data-act="soa" data-id="${esc(s.id)}" data-v="applicable" aria-pressed="${soa === 'applicable'}">${esc(t('soa.applicable'))}</button><button type="button" class="seg-btn" data-act="soa" data-id="${esc(s.id)}" data-v="not_applicable" aria-pressed="${soa === 'not_applicable'}">${esc(t('soa.notApplicable'))}</button></div>`
    + `</div>${heldNote(s)}</div>`
    + areas.map(areaCard).join('')
    + `</div>`;
}
function renderRows() {
  const vis = visibleAreas();
  const el = $('#rows');
  let out = '';
  for (const d of domainsOf(state.baseline)) {
    const subs = subsOf(d.id).map((s) => subBlock(s, vis)).filter(Boolean);
    if (!subs.length) continue;
    const n = subsOf(d.id).flatMap((s) => areasOf(s.id)).filter((a) => vis.has(a.id)).reduce((k, a) => k + a.controls.length, 0);
    out += `<section class="domain" id="dom-${esc(d.id.replace(':', '-'))}"><div class="domain-head"><span class="dcode">${esc(d.ref)}</span><h3>${esc(T(d))}</h3><span class="dmeta">${n} ${esc(controls(n))}</span></div>${subs.join('')}</section>`;
  }
  el.innerHTML = out;
  const empty = $('#empty');
  empty.hidden = vis.size > 0;
  empty.textContent = t('empty.search');
}
function renderTools() {
  const filters = ['all', 'implemented', 'partial', 'gap', 'proof', 'na', 'unset'];
  $('#rtools').innerHTML =
    `<div class="search"><label class="sr" for="q">${esc(t('search.label'))}</label><input id="q" type="search" value="${esc(state.q)}" placeholder="${esc(t('search.placeholder'))}" autocomplete="off"></div>`
    + `<div class="seg" role="group" aria-label="${esc(t('filter.label'))}">${filters.map((f) => `<button type="button" class="seg-btn" data-act="filter" data-filter="${f}" aria-pressed="${state.filter === f}">${esc(t('filter.' + f))}</button>`).join('')}</div>`
    + `<button type="button" class="btn" data-act="reset">${esc(t('action.reset'))}</button>`;
}
function renderRegister() {
  reevaluate();
  renderSummary();
  renderIndex();
  renderTools();
  renderRows();
}
// Cheap path after one status click: patch the row, then refresh the numbers.
function refreshControl(id) {
  const row = $(`[data-ctrl="${CSS.escape(id)}"]`);
  if (row) {
    const st = statusOf(id);
    row.className = 'ctrl ' + (st ? 's-' + st : '');
    $$('.st-btn', row).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.st === st)));
    refreshToggle(id);
    const panel = $('.proof', row);
    if (panel) panel.outerHTML = proofPanel(...controlOf(id));
  }
  reevaluate();
  refreshHeld();
  renderSummary();
  renderIndex();
}

/* ---------- statement of applicability ---------- */
const subRef = (s) => `${short(IX.baselines.get(s.baseline))} ${s.ref}`;
function soaQuestions() {
  return `<section class="card ask"><h3>${esc(t('soa.askTitle'))}</h3><p class="muted">${esc(t('soa.askIntro'))}</p>`
    + BUNDLE.assessment.questions.map((q) => {
      const v = state.a.services[q.id] || '';
      const btn = (x) => `<button type="button" class="seg-btn" data-act="service" data-q="${q.id}" data-v="${x}" aria-pressed="${v === x}">${esc(t('soa.' + x))}</button>`;
      const may = v !== 'no' ? '' : `<div class="may"><span class="muted">${esc(t('soa.may'))}</span><ul>` + q.subs.map((id) => {
        const s = IX.subdomains.get(id);
        return `<li><span><b>${esc(subRef(s))}</b> ${esc(T(s))}</span>${excluded(id) ? `<span class="muted">${esc(t('soa.left'))}</span>${state.a.soaNotes[id] ? '' : `<button type="button" class="link" data-act="soa-explain" data-id="${esc(id)}">${esc(t('soa.explain'))}</button>`}` : `<button type="button" class="btn small" data-act="leave" data-id="${esc(id)}">${esc(t('soa.leave'))}</button>`}</li>`;
      }).join('') + `</ul></div>`;
      return `<div class="ask-item"><span class="q" id="q-${q.id}">${esc(N(q))}</span><div class="seg" role="group" aria-labelledby="q-${q.id}">${btn('yes')}${btn('no')}</div>${may}</div>`;
    }).join('') + `</section>`;
}
function renderSoa() {
  reevaluate();
  const el = $('#panel-soa');
  el.innerHTML =
    `<div class="panel-head"><h2>${esc(t('soa.title'))}</h2><p>${esc(t('soa.intro'))}</p></div>`
    + soaQuestions()
    + `<p class="soa-count">${esc(t('soa.count', { a: EV.soa.applicable, n: EV.soa.not_applicable, t: BUNDLE.corf.subdomains.length }))}</p>`
    + BUNDLE.corf.baselines.map((b) => `<section class="soa-base"><h3>${esc(T(b))}</h3>` + domainsOf(b.id).filter((d) => subsOf(d.id).length).map((d) => `<h4>${esc(d.ref)} ${esc(T(d))}</h4><div class="soa-list">`
      + subsOf(d.id).map((s) => {
        const mark = state.a.soa[s.id] || '';
        const ev = EV.subMap.get(s.id);
        const ground = state.a.soaGround[s.id] || '';
        return `<div class="soa-item ${mark === 'not_applicable' ? 'excluded' : ''}" data-soa="${esc(s.id)}"><span class="scode">${esc(s.ref)}</span><span class="stitle">${esc(T(s))}</span><span class="smeta">${ev.total} ${esc(controls(ev.total))}</span>`
          + `<div class="seg" role="group" aria-label="${esc(s.ref)}"><button type="button" class="seg-btn" data-act="soa" data-id="${esc(s.id)}" data-v="applicable" aria-pressed="${mark === 'applicable'}">${esc(t('soa.applicable'))}</button><button type="button" class="seg-btn" data-act="soa" data-id="${esc(s.id)}" data-v="not_applicable" aria-pressed="${mark === 'not_applicable'}">${esc(t('soa.notApplicable'))}</button></div>`
          + (mark === 'not_applicable' ? `<div class="soa-note"><label class="field"><span>${esc(t('soa.ground'))}</span><select data-act="ground" data-id="${esc(s.id)}"><option value="">${esc(t('soa.groundPick'))}</option>${BUNDLE.assessment.grounds.map((g) => `<option value="${g.id}" ${ground === g.id ? 'selected' : ''}>${esc(N(g))}</option>`).join('')}</select></label><label class="field"><span>${esc(t('soa.justification'))}</span><textarea data-act="soa-note" data-id="${esc(s.id)}" placeholder="${esc(t('soa.justificationPlaceholder'))}">${esc(state.a.soaNotes[s.id] || '')}</textarea></label></div>` : '')
          + `</div>`;
      }).join('') + `</div>`).join('') + `</section>`).join('');
}

/* ---------- the assessment file ---------- */
const PARTS = ['summary', 'soa', 'eval', 'controls', 'open', 'exempt'];
function entityForm() {
  const e = state.a.entity;
  const year = Number(today().slice(0, 4));
  const years = [...new Set([e.year, ...[year, year + 1, year + 2].map(String)].filter(Boolean))].sort();
  const box = (k, input) => `<label class="field"><span>${esc(t('file.' + k))}</span>${input}</label>`;
  const line = (k) => box(k, `<input type="text" data-act="entity" data-k="${k}" value="${esc(e[k] || '')}" autocomplete="off" maxlength="200">`);
  const date = (k) => box(k, `<input type="date" data-act="entity" data-k="${k}" value="${esc(e[k] || '')}">`);
  const pick = (k, none, list) => box(k, `<select data-act="entity" data-k="${k}"><option value="">${none}</option>${list.map(([v, l]) => `<option value="${esc(v)}" ${e[k] === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`);
  return `<form class="you" autocomplete="off">${line('name')}${pick('type', esc(t('file.typePick')), BUNDLE.assessment.entities.map((x) => [x.id, N(x)]))}${pick('year', '', years.map((y) => [y, y]))}${line('assessor')}${date('approved')}${date('contract')}</form>`;
}
function circular() {
  const kind = BUNDLE.assessment.entities.find((x) => x.id === state.a.entity.type);
  if (!kind || !kind.asked) return '';
  const n = BUNDLE.assessment.notice;
  const link = (url, label) => `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(label)}</a>`;
  return `<p class="told">${esc(N(n))}</p><p class="told-links">${link(n.url, t('file.circular'))} ${link(n.press, t('file.press'))}</p>`;
}
function figures() {
  const o = EV.overall;
  const due = file.reportDue(BUNDLE, state.a.entity, today());
  const row = (label, value, about) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd>${about ? `<dd class="about-it">${esc(about)}</dd>` : ''}</div>`;
  return `<dl class="figures">` + row(t('file.figure'), o.assessed ? pct(o.compliance) : t('status.unset'), '') + row(t('file.figureProven'), o.assessed ? pct(o.provenCompliance) : t('status.unset'), t('file.figureWhy'))
    + (due ? row(t('file.due'), dateText(due.date), daysLeft(due.days)) : '') + `</dl>`;
}
function checkList() {
  const list = file.checks(BUNDLE, state.a, EV);
  return (file.isReady(list) ? `<p class="ready">${esc(t('file.ready'))}</p>` : '')
    + `<ol class="checks">` + list.map((c) => `<li class="${c.open.length ? '' : 'ok'}"><span class="what">${esc(t('chk.' + c.id))}</span><div class="track" aria-hidden="true"><i data-w="${c.total ? core.whole(c.done / c.total) : 100}"></i></div><span class="count">${esc(c.total ? t('file.done', { a: c.done, b: c.total }) : t('file.nothing'))}</span>`
      + (c.open.length ? `<button type="button" class="btn small" data-act="go" data-check="${c.id}" aria-label="${esc(pair(t('file.go'), t('chk.' + c.id)))}">${esc(t('file.go'))}</button>` : `<span class="btn small ghost" aria-hidden="true"></span>`) + `</li>`).join('') + `</ol>`;
}
function evalTable() {
  return `<div class="cw-tools"><div class="seg" role="group" aria-label="${esc(t('register.baseline'))}">${BUNDLE.corf.baselines.map((b) => `<button type="button" class="seg-btn" data-act="eval-baseline" data-b="${b.id}" aria-pressed="${state.evalBase === b.id}">${esc(short(b))}</button>`).join('')}</div></div>`
    + domainsOf(state.evalBase).filter((d) => subsOf(d.id).length).map((d) => {
      const ev = EV.domains.find((x) => x.id === d.id);
      return `<section class="ev-dom"><div class="ev-head"><h4>${esc(d.ref)} ${esc(T(d))}</h4><span>${esc(t('compliance.title'))} <b><bdi dir="ltr">${pct(ev.compliance)}</bdi></b></span><span>${esc(t('maturity.title'))} <b data-dlevel="${esc(d.id)}">${ev.maturity ?? '-'}</b></span></div><div class="ev-list">`
        + subsOf(d.id).map((s) => {
          const x = EV.subMap.get(s.id);
          const name = `<span class="ev-name"><b>${esc(s.ref)}</b> ${esc(T(s))}</span>`;
          if (!x.applicable) return `<div class="ev-row out" data-eval="${esc(s.id)}">${name}<span class="muted">${esc(t(x.soa === 'not_applicable' ? 'eval.outside' : 'status.notapplicable'))}</span></div>`;
          const area = (k) => `<label class="field"><span>${esc(t('eval.' + k))}</span><textarea data-act="eval" data-k="${k}" data-id="${esc(s.id)}" placeholder="${esc(t(`eval.${k}Hint`))}">${esc(state.a[k][s.id] || '')}</textarea></label>`;
          return `<div class="ev-row" data-eval="${esc(s.id)}">${name}<div class="ev-pct"><span>${esc(t('compliance.title'))}</span><b>${pct(x.compliance)}</b><small>${frac(x.counts.implemented, x.applicable)}</small></div><label class="field ev-level"><span>${esc(t('maturity.title'))}</span>${levelSelect(s)}${heldNote(s)}</label>${area('why')}${area('improve')}</div>`;
        }).join('') + `</div></section>`;
    }).join('');
}
function renderFile() {
  reevaluate();
  const el = $('#panel-file');
  el.innerHTML =
    `<div class="panel-head"><h2>${esc(t('file.title'))}</h2><p>${esc(t('file.intro'))}</p></div>`
    + `<div class="file-top"><section class="card"><h3>${esc(t('file.you'))}</h3>${entityForm()}<div id="told">${circular()}</div></section><section class="card" id="file-figures">${figures()}</section></div>`
    + `<section class="card" id="file-checks"><div class="card-head"><h3>${esc(t('file.left'))}</h3><button type="button" class="link" data-act="example">${esc(t('file.example'))}</button></div><div id="check-list">${checkList()}</div></section>`
    + `<section class="card" id="file-down"><div class="card-head"><h3>${esc(t('down.title'))}</h3><button type="button" class="btn btn-primary" data-act="xlsx">${esc(t('down.button'))}</button></div><dl class="parts">${PARTS.map((k) => `<div><dt>${esc(t('down.' + k))}</dt><dd>${esc(t(`down.${k}Is`))}</dd></div>`).join('')}</dl><p class="muted">${esc(t('down.official'))}</p></section>`
    + `<section id="file-eval"><h3 class="ev-title">${esc(t('eval.title'))}</h3><p class="ev-intro">${esc(t('eval.intro'))}</p><div id="eval-table">${evalTable()}</div></section>`;
  setWidths(el);
}
// After typing in the file only the figures and the list move, so the field keeps the cursor.
function refreshFile() {
  reevaluate();
  $('#file-figures').innerHTML = figures();
  $('#told').innerHTML = circular();
  const list = $('#check-list');
  list.innerHTML = checkList();
  setWidths(list);
  renderMini();
  refreshHeld();
  $$('[data-dlevel]').forEach((x) => { x.textContent = EV.domains.find((d) => d.id === x.dataset.dlevel).maturity ?? '-'; });
}
// From a line of the list to the first thing that is still open under it.
function goTo(check) {
  const first = file.checks(BUNDLE, state.a, EV).find((c) => c.id === check).open[0];
  const land = (el, field) => { if (!el) return; el.scrollIntoView({ block: 'center' }); if (field) field.focus({ preventScroll: true }); };
  if (check === 'entity') { const f = $(`.you [data-k="${first}"]`); land(f, f); return; }
  if (check === 'soa' || check === 'reasons') {
    showTab('soa');
    const row = $(`[data-soa="${CSS.escape(first)}"]`);
    land(row, check === 'soa' ? $('.seg-btn', row) : state.a.soaGround[first] ? $('textarea', row) : $('select', row));
    return;
  }
  if (check === 'assessed' || check === 'alone' || check === 'evidence') {
    state.baseline = IX.controls.get(first).baseline; state.q = '';
    state.filter = { assessed: 'unset', alone: 'na', evidence: 'proof' }[check];
    if (check !== 'assessed') state.proofOpen.add(first);
    showTab('register');
    const row = $(`[data-ctrl="${CSS.escape(first)}"]`);
    land(row, row && (check === 'assessed' ? $('.st-btn', row) : check === 'alone' ? $('textarea', row) : $$('input[data-act="ev"]', row).find((i) => !i.value)));
    return;
  }
  state.evalBase = IX.subdomains.get(first).baseline;
  $('#eval-table').innerHTML = evalTable();
  const row = $(`[data-eval="${CSS.escape(first)}"]`);
  land(row, row && (check === 'why' || check === 'improve' ? $(`[data-k="${check}"]`, row) : $('select', row)));
}
async function downloadFile() {
  const sheets = file.sheets(BUNDLE, state.a, state.lang, today());
  const bytes = await buildXlsx(sheets, { deflate: browserDeflate(), title: t('file.title') });
  download(file.fileName(BUNDLE, state.a, state.lang, today()), bytes, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  flash(t('down.done'));
}
async function openExample() {
  const { schema, ...rest } = persisted();
  if (Object.values(rest).some((x) => Object.keys(x).length) && !confirm(t('file.exampleConfirm'))) return;
  const { sample } = await import('./sample.js');
  state.a = sample(BUNDLE, state.lang);
  state.proofOpen.clear();
  saveAssessment();
  rerenderCurrent();
  flash(t('file.exampleOpen'));
}

/* ---------- crosswalk ---------- */
function refOptions(f) {
  if (f === 'iso') return BUNDLE.iso.controls.map((c) => ({ id: c.id, label: `${c.id} ${N(c)}` }));
  if (f === 'pci') return BUNDLE.pci.groups.map((g) => ({ id: g.id, label: `${g.id} ${N(g)}` }));
  return BUNDLE.swift.controls.map((c) => ({ id: c.id, label: `${c.id} ${N(c)}${c.mandatory ? '' : ' (' + t('fw.advisory') + ')'}` }));
}
function renderCrosswalk() {
  const f = state.cw.framework;
  const opts = refOptions(f);
  if (!opts.some((o) => o.id === state.cw.ref)) state.cw.ref = opts[0].id;
  const r = core.reverseLookup(BUNDLE, f, state.cw.ref);
  const label = core.referenceLabel(BUNDLE, f, state.cw.ref);
  const others = core.FRAMEWORKS.filter((x) => x !== f);
  $('#cw-shell').innerHTML =
    `<div class="panel-head"><h2>${esc(t('cw.title'))}</h2><p>${esc(t('cw.intro'))}</p></div>`
    + `<div class="card cw-result"><h3>${esc(t('cw.reverse'))}</h3><p class="muted">${esc(t('cw.reverseIntro'))}</p>`
    + `<div class="cw-tools"><div class="seg" role="group" aria-label="${esc(t('cw.reverse'))}">${core.FRAMEWORKS.map((x) => `<button type="button" class="seg-btn" data-act="cw-framework" data-f="${x}" aria-pressed="${f === x}">${esc(t('cw.' + x))}</button>`).join('')}</div>`
    + `<label class="sr" for="cw-ref">${esc(t('cw.pick'))}</label><select id="cw-ref" data-act="cw-ref">${opts.map((o) => `<option value="${esc(o.id)}" ${o.id === state.cw.ref ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select></div>`
    + `<div><strong>${esc(t('cw.' + f))} ${esc(state.cw.ref)}</strong> ${esc(label ? N(label) : '')}</div>`
    + `<div class="areas">` + (r.areas.length ? r.areas.map((a) => `<a href="#area-${esc(a.id.replace(':', '-'))}" data-act="goto-area" data-id="${esc(a.id)}"><span class="ac">${esc(areaRef(a))}</span> ${esc(T(a))}</a>`).join('') : `<span class="muted">${esc(t('cw.none'))}</span>`) + `</div>`
    + `<div class="cw-derived">` + others.map((x) => `<div><span class="dl">${esc(pair(t('cw.' + x), t('cw.derived')))}</span><div class="chips">${r.derived[x].length ? r.derived[x].map((id) => { const o = core.referenceLabel(BUNDLE, x, id); return `<span class="chip ${x}" title="${esc(o ? N(o) : '')}">${esc(id)}</span>`; }).join('') : `<span class="muted">${esc(t('cw.none'))}</span>`}</div></div>`).join('') + `</div>`
    + `</div>`
    + `<div class="cw-tools"><div class="seg" role="group" aria-label="${esc(t('register.baseline'))}">${BUNDLE.corf.baselines.map((b) => `<button type="button" class="seg-btn" data-act="cw-baseline" data-b="${b.id}" aria-pressed="${state.cw.baseline === b.id}">${esc(short(b))}</button>`).join('')}</div></div>`
    + `<div class="cw-head"><span>${esc(t('register.area'))}</span><span>${esc(t('cw.iso'))}</span><span>${esc(t('cw.pci'))}</span><span>${esc(t('cw.swift'))}</span></div>`;
  const col = (list, cls, lbl) => `<div class="cw-col"><div class="cl">${esc(lbl)}</div><div class="chips">${list.length ? list.map((x) => `<span class="chip ${cls} ${x.mandatory === false ? 'adv' : ''}" title="${esc(N(x))}">${esc(x.id)}</span>`).join('') : `<span class="muted">${esc(t('cw.none'))}</span>`}</div></div>`;
  $('#cw-list').innerHTML = BUNDLE.corf.areas.filter((a) => a.baseline === state.cw.baseline).map((a) => {
    const cw = core.crosswalkOf(BUNDLE, a.id);
    return `<div class="cw-row"><div class="cw-area"><span class="ac">${esc(a.ref)}</span><h4>${esc(T(a))}</h4></div>${col(cw.iso, 'iso', t('cw.iso'))}${col(cw.pci, 'pci', t('cw.pci'))}${col(cw.swift, 'swift', t('cw.swift'))}</div>`;
  }).join('');
}

/* ---------- references ---------- */
function renderFrameworks() {
  const f = state.fw;
  const mapped = (id) => (IX.reverse[f].get(id) || []).length;
  let body = '';
  if (f === 'iso') {
    body = BUNDLE.iso.themes.map((th) => `<div class="fw-group"><h3>${esc(th.id)} ${esc(N(th))}</h3><div class="fw-list cols">` + BUNDLE.iso.controls.filter((c) => c.theme === th.id).map((c) => `<div class="fw-item"><span class="fid">${esc(c.id)}</span><span class="ft">${esc(N(c))}</span><span class="fm">${esc(matches(mapped(c.id)))}</span></div>`).join('') + `</div></div>`).join('');
  } else if (f === 'pci') {
    body = BUNDLE.pci.requirements.map((r) => `<div class="fw-group"><h3>${esc(r.id)} ${esc(N(r))}</h3><div class="fw-list">` + BUNDLE.pci.groups.filter((g) => g.req === r.id).map((g) => `<div class="fw-item"><span class="fid">${esc(g.id)}</span><span class="ft">${esc(N(g))}</span><span class="fm">${esc(matches(mapped(g.id)))}</span></div>`).join('') + `</div></div>`).join('');
  } else {
    body = `<p class="muted">${esc(N({ en: BUNDLE.swift.note_en, ar: BUNDLE.swift.note_ar }))}</p>` + BUNDLE.swift.principles.map((p) => { const o = BUNDLE.swift.objectives.find((x) => x.id === p.objective); return `<div class="fw-group"><h3>${esc(N(o))}: ${esc(p.id)} ${esc(N(p))}</h3><div class="fw-list">` + BUNDLE.swift.controls.filter((c) => c.principle === p.id).map((c) => `<div class="fw-item"><span class="fid">${esc(c.id)}</span><span class="ft">${esc(N(c))}</span><span class="tag ${c.mandatory ? 'mand' : 'adv'}">${esc(c.mandatory ? t('fw.mandatory') : t('fw.advisory'))}</span><span class="fm">${esc(matches(mapped(c.id)))}</span><span class="fd">${esc(D(c))}</span></div>`).join('') + `</div></div>`; }).join('');
  }
  const ver = { iso: BUNDLE.iso, pci: BUNDLE.pci, swift: BUNDLE.swift }[f];
  $('#panel-frameworks').innerHTML =
    `<div class="panel-head"><h2>${esc(t('fw.title'))}</h2><p>${esc(t('fw.intro'))}</p></div>`
    + `<div class="cw-tools"><div class="seg" role="group" aria-label="${esc(t('fw.title'))}">${core.FRAMEWORKS.map((x) => `<button type="button" class="seg-btn" data-act="fw" data-f="${x}" aria-pressed="${f === x}">${esc(t('cw.' + x))}</button>`).join('')}</div><span class="muted">${esc(state.lang === 'ar' ? ver.version_ar : ver.version_en)}</span></div>`
    + body;
}

/* ---------- report ---------- */
function renderReport() {
  reevaluate();
  const o = EV.overall;
  const dateStr = new Date().toLocaleDateString(state.lang === 'ar' ? 'ar-KW-u-nu-latn' : 'en-GB', { year: 'numeric', month: 'long', day: 'numeric' });
  // On a phone each row becomes a small block, and every figure takes its label from data-k.
  const cols = ['compliance.title', 'maturity.title', 'col.assessed', 'col.open'].map((k) => t(k));
  const row = (x, title, cls) => `<tr class="${cls}"><th scope="row">${esc(title)}</th>`
    + [pct(x.compliance), x.maturity ?? '-', frac(x.assessed, x.total), x.counts.partial + x.counts.not_implemented].map((v, i) => `<td class="num" data-k="${esc(cols[i])}">${v}</td>`).join('') + `</tr>`;
  const rows = [];
  for (const b of EV.baselines) {
    rows.push(row(b, T(b), 'base'));
    for (const d of EV.domains.filter((x) => x.baseline === b.id && x.total)) rows.push(row(d, `${d.ref} ${T(d)}`, ''));
  }
  $('#panel-report').innerHTML =
    `<div class="panel-head"><h2>${esc(t('report.title'))}</h2><p>${esc(t('report.intro'))}</p></div>`
    + `<div class="report-card">`
    + `<div class="report-actions"><button type="button" class="btn btn-primary" data-act="export">${esc(t('report.export'))}</button><button type="button" class="btn" data-act="import">${esc(t('report.import'))}</button><button type="button" class="btn" data-act="print">${esc(t('report.print'))}</button></div>`
    + `<p class="muted">${state.a.entity.name ? `<b>${esc(state.a.entity.name)}</b><br>` : ''}${esc(t('report.generated', { d: dateStr }))}</p>`
    + `<div class="rep-grid">`
    + `<div class="rep-stat"><div class="n">${o.assessed ? pct(o.compliance) : '-'}</div><div class="k">${esc(t('compliance.overall'))}</div></div>`
    + `<div class="rep-stat"><div class="n">${o.maturity ?? '-'}</div><div class="k">${esc(t('maturity.average'))}</div></div>`
    + `<div class="rep-stat"><div class="n met">${o.counts.implemented}</div><div class="k">${esc(t('status.implemented'))}</div></div>`
    + `<div class="rep-stat"><div class="n">${o.counts.partial}</div><div class="k">${esc(t('status.partial'))}</div></div>`
    + `<div class="rep-stat"><div class="n gap">${o.counts.not_implemented}</div><div class="k">${esc(t('status.notimplemented'))}</div></div>`
    + `<div class="rep-stat"><div class="n">${o.counts.not_applicable}</div><div class="k">${esc(t('status.notapplicable'))}</div></div>`
    + `<div class="rep-stat"><div class="n">${o.counts.unset}</div><div class="k">${esc(t('status.unset'))}</div></div>`
    + `<div class="rep-stat"><div class="n">${EV.soa.applicable}</div><div class="k">${esc(t('soa.pair', { n: EV.soa.not_applicable }))}</div></div>`
    + `</div>`
    + `<table class="rep-table"><thead><tr><th scope="col">${esc(t('register.domain'))}</th>${cols.map((k) => `<th scope="col" class="num">${esc(k)}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`
    + `<h3>${esc(t('report.gaps'))}</h3><p class="muted">${esc(t('report.gapsIntro'))}</p>`
    + (EV.gaps.length ? `<ol class="gaps">${EV.gaps.slice(0, 15).map((g) => `<li><span class="ac">${esc(areaRef(g))}</span> ${esc(T(g))} <span class="muted">${frac(g.open, g.applicable)}</span></li>`).join('')}</ol>` : `<p>${esc(t('report.noGaps'))}</p>`)
    + `</div>`;
}

/* ---------- about ---------- */
function renderAbout() {
  const p = BUNDLE.project;
  const src = BUNDLE.sources;
  $('#panel-about').innerHTML =
    `<div class="about"><h2>${esc(t('about.title'))}</h2><div class="about-main">`
    + `<p>${esc(t('about.what'))}</p><p>${esc(t('about.how'))}</p><p>${esc(t('about.level'))}</p><p>${esc(t('about.file'))}</p>`
    + `<h3>${esc(t('about.nameTitle'))}</h3><p>${esc(t('about.name'))}</p>`
    + `<h3>MCP</h3><p>${esc(t('about.mcp'))}</p><p><code>npx -y github:${esc(p.owner)}/${esc(p.repo)}</code></p>`
    + `<p class="disc">${esc(t('about.disclaimer'))}</p></div><div class="about-side">`
    + `<h3>${esc(t('about.sources'))}</h3><p>${esc(t('about.source'))}</p><ul>${src.sources.map((s) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(N(s))}</a>: ${esc(N(s.use))}</li>`).join('')}</ul>`
    + `<p>${esc(t('about.counts'))}</p>`
    + `<h3>${esc(t('about.code'))}</h3><p><a href="https://github.com/${esc(p.owner)}/${esc(p.repo)}" target="_blank" rel="noopener">github.com/${esc(p.owner)}/${esc(p.repo)}</a></p>`
    + `</div></div>`;
}

const RENDERERS = { register: renderRegister, soa: renderSoa, file: renderFile, crosswalk: renderCrosswalk, frameworks: renderFrameworks, report: renderReport, about: renderAbout };

function showTab(tab) {
  state.tab = tab;
  $$('#tabs [role="tab"]').forEach((b) => {
    const on = b.dataset.tab === tab;
    b.setAttribute('aria-selected', on ? 'true' : 'false');
    b.tabIndex = on ? 0 : -1;
  });
  $$('.main [role="tabpanel"]').forEach((p) => { p.hidden = p.id !== 'panel-' + tab; });
  RENDERERS[tab]();
  renderMini();
}
// A new tab starts at its top, also when the last one was read half way down.
function openTab(tab) {
  showTab(tab);
  const bar = $('#tabbar');
  const top = $('#main').getBoundingClientRect().top + window.scrollY - bar.offsetHeight;
  if (window.scrollY > top) window.scrollTo(0, top);
}

/* ---------- popup ---------- */
let lastFocus = null;
function showDisclaimer() {
  lastFocus = document.activeElement;
  const wrap = document.createElement('div');
  wrap.className = 'modal-backdrop';
  wrap.id = 'disclaimer';
  const dir = state.lang === 'ar' ? 'rtl' : 'ltr';
  wrap.innerHTML =
    `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="dt" dir="${dir}" lang="${state.lang}">`
    + `<div class="modal-body">`
    + `<h2 id="dt">${esc(t('popup.title'))}</h2>`
    + `<p>${esc(t('popup.body1'))}</p><p>${esc(t('popup.body2'))}</p>`
    + `<div class="modal-actions"><button type="button" class="modal-ack" data-act="ack">${esc(t('popup.ack'))}</button></div>`
    + `</div></div>`;
  // The page behind the scrim is inert while the notice is up, so Tab and Shift+Tab stay inside the dialog.
  for (const el of document.querySelectorAll('.skip, .page')) el.inert = true;
  document.body.appendChild(wrap);
  $('.modal-ack', wrap).focus();
  wrap.addEventListener('click', (e) => { if (e.target === wrap) closeDisclaimer(); });
}
function closeDisclaimer() {
  const w = $('#disclaimer');
  if (w) w.remove();
  for (const el of document.querySelectorAll('.skip, .page')) el.inert = false;
  if (lastFocus && lastFocus.focus) lastFocus.focus();
}

/* ---------- events ---------- */
function download(name, text, type) {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function flash(msg) {
  const f = $('#flash');
  f.textContent = msg; f.hidden = false;
  clearTimeout(flash._t);
  flash._t = setTimeout(() => { f.hidden = true; }, 1800);
}
function rerenderCurrent() { RENDERERS[state.tab](); renderMini(); }

function onClick(e) {
  const tab = e.target.closest('#tabs [role="tab"]');
  if (tab) { openTab(tab.dataset.tab); return; }
  const dom = e.target.closest('.dindex a');
  if (dom) {
    e.preventDefault();
    const target = $('#dom-' + dom.dataset.dom);
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }
  const btn = e.target.closest('[data-act]');
  if (!btn) return;
  const act = btn.dataset.act;
  if (act === 'ack') { closeDisclaimer(); return; }
  if (act === 'status') {
    const id = btn.dataset.id, st = btn.dataset.st;
    if (state.a.status[id] === st) delete state.a.status[id]; else state.a.status[id] = st;
    saveAssessment();
    if (state.filter === 'all') refreshControl(id); else renderRegister();
    return;
  }
  if (act === 'soa') {
    const id = btn.dataset.id, v = btn.dataset.v;
    if (state.a.soa[id] === v) delete state.a.soa[id]; else state.a.soa[id] = v;
    if (state.a.soa[id] !== 'not_applicable') { delete state.a.soaNotes[id]; delete state.a.soaGround[id]; }
    saveAssessment();
    rerenderCurrent();
    return;
  }
  if (act === 'service') {
    const { q, v } = btn.dataset;
    if (state.a.services[q] === v) delete state.a.services[q]; else state.a.services[q] = v;
    saveAssessment(); renderSoa();
    $(`[data-act="service"][data-q="${q}"][data-v="${v}"]`).focus();
    return;
  }
  if (act === 'leave') { const id = btn.dataset.id; state.a.soa[id] = 'not_applicable'; state.a.soaGround[id] = 'service'; saveAssessment(); renderSoa(); $(`[data-act="soa-explain"][data-id="${CSS.escape(id)}"]`).focus(); return; }
  if (act === 'soa-explain') { const row = $(`[data-soa="${CSS.escape(btn.dataset.id)}"]`); row.scrollIntoView({ behavior: 'smooth', block: 'center' }); $('textarea', row).focus({ preventScroll: true }); return; }
  if (act === 'go') { goTo(btn.dataset.check); return; }
  if (act === 'eval-baseline') { state.evalBase = btn.dataset.b; $('#eval-table').innerHTML = evalTable(); $(`[data-act="eval-baseline"][data-b="${state.evalBase}"]`).focus(); return; }
  if (act === 'xlsx') { downloadFile(); return; }
  if (act === 'example') { openExample(); return; }
  if (act === 'baseline') { state.baseline = btn.dataset.b; renderRegister(); $('#main').scrollIntoView({ block: 'start' }); return; }
  if (act === 'proof-toggle') {
    const id = btn.dataset.id;
    const row = btn.closest('.ctrl');
    const open = !state.proofOpen.has(id);
    if (open) { state.proofOpen.add(id); row.insertAdjacentHTML('beforeend', proofPanel(...controlOf(id))); $('input, textarea', $('.proof', row)).focus(); } else { state.proofOpen.delete(id); $('.proof', row).remove(); }
    btn.setAttribute('aria-expanded', String(open));
    return;
  }
  if (act === 'filter') { state.filter = btn.dataset.filter; renderRegister(); return; }
  if (act === 'reset') {
    if (confirm(t('action.resetConfirm'))) {
      state.a = core.emptyAssessment();
      state.proofOpen.clear();
      saveAssessment();
      renderRegister();
      flash(t('action.cleared'));
    }
    return;
  }
  if (act === 'export') { download('sadu-assessment.json', JSON.stringify(persisted(), null, 2), 'application/json'); return; }
  if (act === 'import') { $('#import-file').click(); return; }
  if (act === 'print') { window.print(); return; }
  if (act === 'cw-framework') { state.cw.framework = btn.dataset.f; renderCrosswalk(); return; }
  if (act === 'cw-baseline') { state.cw.baseline = btn.dataset.b; renderCrosswalk(); return; }
  if (act === 'fw') { state.fw = btn.dataset.f; renderFrameworks(); return; }
  if (act === 'goto-area') {
    e.preventDefault();
    const id = btn.dataset.id;
    const a = IX.areas.get(id);
    if (!a) return;
    state.baseline = a.baseline; state.q = ''; state.filter = 'all';
    showTab('register');
    const target = $('#area-' + CSS.escape(id.replace(':', '-')));
    if (target) { target.scrollIntoView({ behavior: 'smooth', block: 'center' }); target.setAttribute('tabindex', '-1'); target.focus({ preventScroll: true }); }
    return;
  }
}
function setEvidence(id, k, v) {
  const x = { ...(state.a.evidence[id] || {}) };
  if (v) x[k] = v; else delete x[k];
  if (Object.keys(x).length) state.a.evidence[id] = x; else delete state.a.evidence[id];
  saveAssessment();
  refreshToggle(id);
}
function onInput(e) {
  const q = e.target.closest('#q');
  if (q) { state.q = q.value; renderSummary(); renderIndex(); renderRows(); return; }
  const note = e.target.closest('textarea[data-act="note"]');
  if (note) { const id = note.dataset.id, v = note.value; if (v.trim()) state.a.notes[id] = v; else delete state.a.notes[id]; saveAssessment(); refreshToggle(id); return; }
  const ev = e.target.closest('input[data-act="ev"]');
  if (ev) { setEvidence(ev.dataset.id, ev.dataset.k, ev.value.trim() ? ev.value : ''); return; }
  const mine = e.target.closest('[data-act="entity"]');
  if (mine) { const { k } = mine.dataset; if (mine.value.trim()) state.a.entity[k] = mine.value; else delete state.a.entity[k]; saveAssessment(); refreshFile(); return; }
  const words = e.target.closest('textarea[data-act="eval"]');
  if (words) { const { k, id } = words.dataset; if (words.value.trim()) state.a[k][id] = words.value; else delete state.a[k][id]; saveAssessment(); refreshFile(); return; }
  const sn = e.target.closest('textarea[data-act="soa-note"]');
  if (sn) { const id = sn.dataset.id, v = sn.value; if (v.trim()) state.a.soaNotes[id] = v; else delete state.a.soaNotes[id]; saveAssessment(); return; }
}
function onChange(e) {
  const sel = e.target.closest('select[data-act="maturity"]');
  if (sel) {
    const id = sel.dataset.id, v = Number(sel.value);
    if (core.MATURITY.includes(v)) state.a.maturity[id] = v; else delete state.a.maturity[id];
    saveAssessment();
    if (state.tab === 'file') { refreshFile(); return; }
    reevaluate(); renderSummary(); refreshHeld();
    return;
  }
  const ground = e.target.closest('select[data-act="ground"]');
  if (ground) { if (ground.value) state.a.soaGround[ground.dataset.id] = ground.value; else delete state.a.soaGround[ground.dataset.id]; saveAssessment(); return; }
  const tick = e.target.closest('input[data-act="exempt"]');
  if (tick) { setEvidence(tick.dataset.id, 'exempt', tick.checked); return; }
  const ref = e.target.closest('#cw-ref');
  if (ref) { state.cw.ref = ref.value; renderCrosswalk(); return; }
  const file = e.target.closest('#import-file');
  if (file && file.files && file.files[0]) {
    const f = file.files[0];
    f.text().then((txt) => {
      const parsed = JSON.parse(txt);
      if (!parsed || parsed.schema !== core.SCHEMA) throw new Error('schema');
      state.a = core.validateAssessment(BUNDLE, parsed);
      saveAssessment();
      rerenderCurrent();
      flash(t('action.imported'));
    }).catch(() => flash(t('action.importFailed')));
    file.value = '';
  }
}
function onKeydown(e) {
  if (e.key === 'Escape' && $('#disclaimer')) { closeDisclaimer(); return; }
  if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && e.target.closest('#tabs [role="tab"]')) {
    const tabs = $$('#tabs [role="tab"]');
    const i = tabs.indexOf(e.target);
    const dir = (e.key === 'ArrowRight' ? 1 : -1) * (state.lang === 'ar' ? -1 : 1);
    const next = tabs[(i + dir + tabs.length) % tabs.length];
    next.focus({ preventScroll: true }); openTab(next.dataset.tab);
  }
}

$('#lang-toggle').addEventListener('click', () => {
  state.lang = other();
  try { localStorage.setItem(LANG_KEY, state.lang); } catch { /* ignore */ }
  applyChrome();
  showTab(state.tab);
});
$('#theme-toggle').addEventListener('click', () => {
  state.theme = effectiveDark() ? 'light' : 'dark';
  try { localStorage.setItem(THEME_KEY, state.theme); } catch { /* ignore */ }
  applyTheme();
});
document.addEventListener('click', onClick);
document.addEventListener('input', onInput);
document.addEventListener('change', onChange);
document.addEventListener('keydown', onKeydown);

/* ---------- boot ---------- */
async function init() {
  loadState();
  try {
    const res = await fetch('data/bundle.json', { cache: 'no-store' });
    if (!res.ok) throw new Error('http ' + res.status);
    BUNDLE = await res.json();
  } catch (err) {
    document.body.classList.remove('loading');
    $('#boot-error').hidden = false;
    return;
  }
  IX = core.indexBundle(BUNDLE);
  state.a = core.validateAssessment(BUNDLE, state.a);
  applyChrome();
  showTab('register');
  document.body.classList.remove('loading');
  showDisclaimer();
}
init();
