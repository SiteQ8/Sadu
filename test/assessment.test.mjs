import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inflateRawSync, deflateRawSync } from 'node:zlib';
import { bundle as b, ARABIC, arabicLabel, arabicSentence, badComma, pair } from './helpers.mjs';
import * as core from '../docs/assets/core.js';
import * as file from '../docs/assets/assessment.js';
import { sample } from '../docs/assets/sample.js';
import { buildXlsx, crc32, colName } from '../docs/assets/xlsx.js';

const TODAY = '2026-12-24';
const by = (list) => Object.fromEntries(list.map((c) => [c.id, c]));
const plain = (cell) => (cell && typeof cell === 'object' ? cell.v : cell) ?? '';
const table = (s) => s.rows.slice(s.head + 1).map((r) => r.map(plain));

test('the data behind the file is bilingual and names what the framework names', () => {
  const a = b.assessment;
  assert.equal(a.entities.length, 7);
  assert.deepEqual(a.entities.filter((x) => x.asked).map((x) => x.id), ['exchange', 'epay', 'credit'], 'the companies the circular of 2026 addresses');
  assert.deepEqual(a.grounds.map((x) => x.id), core.GROUNDS);
  for (const x of [...a.entities, ...a.grounds]) { pair(x.en, x.ar, x.id); arabicLabel(x.ar, x.id); }
  for (const q of a.questions) { pair(q.en, q.ar, q.id); assert.match(q.en, /\?$/); assert.match(q.ar, /؟$/); assert.ok(!badComma(q.ar) && !/[,;:]/.test(q.ar), q.id); }
  for (const s of b.corf.subdomains) {
    const ex = file.exampleOf(b, s.id);
    for (const k of ['design', 'effect']) { pair(ex[k].en, ex[k].ar, `${s.id} ${k}`); arabicLabel(ex[k].ar, `${s.id} ${k}`); }
  }
  pair(a.notice.en, a.notice.ar, 'notice'); arabicSentence(a.notice.ar, 'notice');
});

test('an empty assessment has every step open that can be open', () => {
  const c = by(file.checks(b, core.emptyAssessment()));
  assert.deepEqual(Object.values(c).map((x) => [x.id, x.done, x.total]), [['entity', 0, 3], ['soa', 0, 93], ['reasons', 0, 0], ['assessed', 0, 875], ['alone', 0, 0], ['evidence', 0, 0], ['rated', 0, 93], ['held', 0, 0], ['why', 0, 0], ['improve', 0, 0]]);
});

test('each step closes when what it asks for is written', () => {
  const a = core.emptyAssessment();
  a.entity = { name: 'X', type: 'exchange', year: '2027' };
  a.soa['crb:8.5'] = 'not_applicable';
  a.status['crb:4.1.1.1'] = 'implemented'; a.status['crb:4.1.1.2'] = 'not_applicable'; a.status['crb:4.1.1.3'] = 'partial';
  a.maturity['crb:4.1'] = 3;
  let c = by(file.checks(b, a));
  assert.equal(c.entity.open.length, 0);
  assert.deepEqual(c.reasons.open, ['crb:8.5']);
  assert.deepEqual(c.alone.open, ['crb:4.1.1.2']);
  assert.deepEqual(c.evidence.open, ['crb:4.1.1.1']);
  assert.deepEqual([c.held.open, c.why.open, c.improve.open], [['crb:4.1'], ['crb:4.1'], ['crb:4.1']]);
  assert.equal(c.assessed.total, 875 - core.controlsOfSub(b, 'crb:8.5').length - 1, 'what is left out is not asked about');
  a.soaGround['crb:8.5'] = 'service';
  assert.deepEqual(by(file.checks(b, a)).reasons.open, ['crb:8.5'], 'a ground without an explanation is not enough');
  a.soaNotes['crb:8.5'] = 'No machines'; a.notes['crb:4.1.1.2'] = 'No board'; a.evidence['crb:4.1.1.1'] = { design: 'Policy', effect: 'Minutes' };
  a.maturity['crb:4.1'] = 2; a.why['crb:4.1'] = 'Most of it works'; a.improve['crb:4.1'] = 'Finish it';
  c = by(file.checks(b, a));
  for (const k of ['reasons', 'alone', 'evidence', 'held', 'why', 'improve']) assert.deepEqual(c[k].open, [], k);
});

test('the report is due six months after the contract, and only for the companies that were asked', () => {
  assert.equal(file.monthsAfter('2026-12-06', 6), '2027-06-06');
  assert.equal(file.monthsAfter('2026-08-31', 6), '2027-02-28');
  assert.equal(file.monthsAfter('2027-08-31', 6), '2028-02-29');
  assert.deepEqual(file.reportDue(b, { type: 'exchange', contract: '2026-12-06' }, TODAY), { date: '2027-06-06', days: 164 });
  assert.equal(file.reportDue(b, { type: 'kw', contract: '2026-12-06' }, TODAY), null);
  assert.equal(file.reportDue(b, { type: 'epay' }, TODAY), null);
});

test('the example survives the import, and both languages give the same figures', () => {
  const sort = (o) => (o && typeof o === 'object' ? Object.fromEntries(Object.keys(o).sort().map((k) => [k, sort(o[k])])) : o);
  const [ar, en] = ['ar', 'en'].map((l) => sample(b, l));
  assert.deepEqual(sort(core.validateAssessment(b, JSON.parse(JSON.stringify(ar)))), sort(ar));
  assert.deepEqual(core.evaluate(b, ar).overall, core.evaluate(b, en).overall);
  for (const t of [ar, en]) for (const x of [t.entity.name, ...Object.values(t.why), ...Object.values(t.improve), ...Object.values(t.soaNotes)]) assert.equal(ARABIC.test(x), t === ar, x);
  for (const x of [...Object.values(ar.why), ...Object.values(ar.improve), ...Object.values(ar.soaNotes)]) arabicLabel(x, x);
  assert.deepEqual(core.evaluate(b, ar).subdomains.filter((s) => s.held).map((s) => s.id), ['crb:5.12'], 'one level waits, to show the rule');
});

test('the sheets hold every sub-domain and every control, in both languages', () => {
  for (const lang of ['ar', 'en']) {
    const a = sample(b, lang);
    const s = Object.fromEntries(file.sheets(b, a, lang, TODAY).map((x) => [x.key, x]));
    assert.deepEqual(Object.keys(s), ['summary', 'soa', 'eval', 'controls', 'open', 'exempt']);
    assert.equal(table(s.soa).length, 93); assert.equal(table(s.eval).length, 93); assert.equal(table(s.controls).length, 875);
    for (const x of Object.values(s)) {
      const width = x.head == null ? 10 : x.rows[x.head].length;
      assert.equal(x.widths.length, width, `${x.key}: a width for every column`);
      for (const r of x.rows) assert.ok(r.length <= width, `${x.key}: no row is wider than its headings`);
      assert.equal(Boolean(x.rtl), lang === 'ar');
      for (const r of x.rows) for (const v of r.map(plain)) { assert.ok(!/undefined|null|NaN|\{/.test(String(v)), `${x.key}: ${v}`); if (lang === 'en') assert.ok(!ARABIC.test(String(v)), `${x.key}: ${v}`); }
    }
    const left = by(file.checks(b, a));
    assert.equal(table(s.open).length, left.assessed.open.length + left.evidence.open.length + left.alone.open.length + Object.values(a.status).filter((x) => x === 'partial' || x === 'not_implemented').length, 'the open sheet and the list on the page agree');
    assert.equal(table(s.exempt).length, Object.values(a.evidence).filter((e) => e.exempt).length);
    const out = table(s.soa).filter((r) => r[6]);
    assert.deepEqual(out.map((r) => r[3]), ['8.4', '8.5', '8.6', '15.1', '15.2', '15.3', '15.4'], 'what is left out carries its reason');
  }
  assert.deepEqual(file.sheets(b, core.emptyAssessment(), 'ar', TODAY).map((x) => x.key), ['summary', 'soa', 'eval', 'controls', 'open'], 'no sheet for exemptions nobody asked for');
});

test('the names of the state and the verdict follow the framework: partly in place is not compliant', () => {
  const a = core.emptyAssessment();
  a.status['crb:4.1.1.1'] = 'implemented'; a.status['crb:4.1.1.2'] = 'partial';
  const rows = table(file.sheets(b, a, 'en', TODAY).find((x) => x.key === 'controls'));
  assert.deepEqual(rows.slice(0, 3).map((r) => [r[0], r[5], r[6]]), [['4.1.1.1', 'Implemented', 'Compliant'], ['4.1.1.2', 'Partially implemented', 'Not compliant'], ['4.1.1.3', 'Not assessed', 'Not assessed']]);
  const open = table(file.sheets(b, a, 'en', TODAY).find((x) => x.key === 'open'));
  assert.deepEqual(open.slice(0, 3).map((r) => r[6]), ['The document that describes it, and proof that it works', 'To be completed', 'To be assessed']);
});

/* ---------- the Excel file itself ---------- */
function unzip(buf) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const files = {};
  let p = 0;
  while (dv.getUint32(p, true) === 0x04034b50) {
    const method = dv.getUint16(p + 8, true), crc = dv.getUint32(p + 14, true), packed = dv.getUint32(p + 18, true), size = dv.getUint32(p + 22, true), nlen = dv.getUint16(p + 26, true);
    const name = new TextDecoder().decode(buf.slice(p + 30, p + 30 + nlen));
    const raw = buf.slice(p + 30 + nlen, p + 30 + nlen + packed);
    const data = method === 8 ? new Uint8Array(inflateRawSync(raw)) : raw;
    assert.equal(data.length, size, name); assert.equal(crc32(data), crc, name);
    files[name] = new TextDecoder().decode(data);
    p += 30 + nlen + packed;
  }
  const end = buf.length - 22;
  assert.equal(dv.getUint32(end, true), 0x06054b50);
  assert.equal(dv.getUint16(end + 10, true), Object.keys(files).length);
  assert.equal(dv.getUint32(end + 16, true), p, 'the directory starts where the files end');
  return files;
}

test('the Excel file is a sound archive with or without packing, and text in it is never a formula', async () => {
  assert.deepEqual([0, 25, 26, 51, 52, 701, 702].map(colName), ['A', 'Z', 'AA', 'AZ', 'BA', 'ZZ', 'AAA']);
  const sheets = [{ name: 'بيان: قابلية/التطبيق', rtl: true, widths: [10, 40], head: 1, rows: [[{ v: 'T', s: 'title' }], [{ v: 'a', s: 'head' }, { v: 'b', s: 'head' }], ['=1+1', 'a & b < c'], [42, { v: 0.5, s: 'pct' }]] }, { name: 'Two', rows: [['x']] }];
  for (const deflate of [null, (x) => new Uint8Array(deflateRawSync(x))]) {
    const z = unzip(await buildXlsx(sheets, { deflate, title: 'T' }));
    const one = z['xl/worksheets/sheet1.xml'];
    assert.match(one, /rightToLeft="1"/); assert.match(one, /a &amp; b &lt; c/); assert.match(one, /<autoFilter ref="A2:B4"\/>/); assert.match(one, /ySplit="2"/);
    assert.ok(!/<f>/.test(one) && /inlineStr[^>]*><is><t[^>]*>=1\+1</.test(one), 'a leading equals sign stays text');
    assert.match(z['xl/workbook.xml'], /_xlnm\.Print_Titles/);
    assert.ok(!/<sheet name="[^"]*[:/]/.test(z['xl/workbook.xml']), 'signs Excel refuses are taken out of the name');
  }
});

test('the whole file of the example is built, and its name suits a file system', async () => {
  const a = sample(b, 'ar');
  const z = unzip(await buildXlsx(file.sheets(b, a, 'ar', TODAY), { deflate: (x) => new Uint8Array(deflateRawSync(x)) }));
  assert.equal(Object.keys(z).filter((n) => n.startsWith('xl/worksheets/')).length, 6);
  assert.equal(file.fileName(b, a, 'ar', TODAY), 'ملف-التقييم-شركة-المثال-للصرافة-2026-12-24.xlsx');
  assert.equal(file.fileName(b, { entity: { name: 'A/B: "C"' } }, 'en', TODAY), 'assessment-file-AB-C-2026-12-24.xlsx');
});
