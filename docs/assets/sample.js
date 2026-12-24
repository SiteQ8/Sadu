// An invented exchange company, half way through preparing its file. Nothing in it comes from a real institution.
// The states are spread by a fixed rule, so the example is the same for everybody.
import * as core from './core.js';
import { exampleOf } from './assessment.js';

const W = {
  name: ['Example Exchange Company', 'شركة المثال للصرافة'],
  assessor: ['An invented assessor', 'جهة تقييم مختلقة'],
  card: ['The company takes no cards and keeps no card data', 'لا تقبل الشركة البطاقات ولا تحتفظ ببياناتها'],
  machines: ['The company has no self-service machines', 'ليس لدى الشركة أجهزة خدمة ذاتية'],
  contactless: ['The company offers no contactless payment', 'لا تقدم الشركة الدفع اللاتلامسي'],
  affiliates: ['The company has no affiliates and belongs to no group', 'ليس للشركة شركات تابعة ولا تنتمي إلى مجموعة'],
  version: ['{x}, version {n}', '{x}، النسخة {n}'],
  dated: ['{x}, September 2026', '{x}، سبتمبر 2026'],
  full: ['All its controls are in place and measured every quarter', 'ضوابطه كلها مطبقة وتقاس كل ربع سنة'],
  most: ['Most of its controls work, and some are not written down', 'أكثر ضوابطه يعمل، وبعضها غير موثق'],
  few: ['The work is done from habit and has no procedure', 'يؤدى العمل بالعادة ولا إجراء مكتوبا له'],
  plan: ['Finish the open controls by the end of March 2027', 'إكمال الضوابط الناقصة قبل نهاية مارس 2027'],
  document: ['Write the missing procedures and approve them by February 2027', 'كتابة الإجراءات الناقصة واعتمادها قبل فبراير 2027'],
  partial: ['In place at head office, two branches are left', 'مطبق في المقر الرئيسي وبقي فرعان'],
  owners: [['Information security', 'أمن المعلومات'], ['Risk', 'المخاطر'], ['Internal audit', 'التدقيق الداخلي'], ['Technology', 'تقنية المعلومات'], ['Procurement', 'المشتريات'], ['Operations', 'العمليات']],
};
const OWNER = { 'crb:4': 1, 'crb:4.4': 2, 'crb:5': 0, 'crb:5.9': 3, 'crb:5.10': 3, 'crb:5.14': 5, 'crb:6': 4, 'crb:7': 0, 'crb:8': 0, 'crb:9': 5, 'orb:3': 1, 'orb:4': 1, 'orb:5': 5, 'orb:6': 3, 'orb:8': 5, 'orb:10': 5 };

// A number from 0 to 1 that depends only on the text.
function spread(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

export function sample(b, lang) {
  const i = lang === 'ar' ? 1 : 0;
  const say = (k, vars = {}) => Object.entries(vars).reduce((s, [n, v]) => s.replace(`{${n}}`, v), W[k][i]);
  const L = (o) => (i ? o.ar : o.en);
  const a = core.emptyAssessment();
  a.entity = { name: say('name'), type: 'exchange', year: '2027', assessor: say('assessor'), approved: '2026-11-24', contract: '2026-12-06' };
  a.services = { digital: 'yes', epay: 'yes', card: 'no', machines: 'no', contactless: 'no', cloud: 'yes', affiliates: 'no' };
  for (const s of b.corf.subdomains) a.soa[s.id] = 'applicable';
  for (const q of b.assessment.questions) {
    if (a.services[q.id] !== 'no') continue;
    for (const id of q.subs) { a.soa[id] = 'not_applicable'; a.soaGround[id] = 'service'; a.soaNotes[id] = say(q.id); }
  }
  for (const s of b.corf.subdomains) {
    if (a.soa[s.id] !== 'applicable') continue;
    const lucky = spread(`sub ${s.id}`) < 0.42;
    const ex = exampleOf(b, s.id);
    const owner = W.owners[OWNER[s.id] ?? OWNER[s.domain] ?? 4][i];
    let short = 0;
    let left = 0;
    for (const id of core.controlsOfSub(b, s.id)) {
      const r = spread(id);
      const state = lucky || r < 0.7 ? 'implemented' : r < 0.85 ? 'partial' : r < 0.96 ? 'not_implemented' : null;
      if (!state) { left += 1; continue; }
      a.status[id] = state;
      if (state !== 'implemented') short += 1;
      const p = spread(`proof ${id}`);
      if (state === 'implemented') a.evidence[id] = { design: say('version', { x: L(ex.design), n: 1 + Math.floor(p * 4) }), ...(p < 0.86 ? { effect: say('dated', { x: L(ex.effect) }) } : {}), owner };
      else a.evidence[id] = { owner, ...(state === 'not_implemented' && p < 0.06 ? { exempt: true } : {}) };
      if (state === 'partial' && p < 0.5) a.notes[id] = say('partial');
    }
    if (spread(`level ${s.id}`) > 0.95) continue;
    const whole = !short && !left;
    a.maturity[s.id] = whole ? (spread(`high ${s.id}`) < 0.2 ? 4 : 3) : spread(`low ${s.id}`) < 0.25 ? 1 : 2;
    a.why[s.id] = say(whole ? 'full' : a.maturity[s.id] === 1 ? 'few' : 'most');
    if (short && spread(`plan ${s.id}`) < 0.8) a.improve[s.id] = say(a.maturity[s.id] === 1 ? 'document' : 'plan');
  }
  a.maturity['crb:5.12'] = 3;                                                     // one level the framework does not allow yet, to show what happens then
  return a;
}
