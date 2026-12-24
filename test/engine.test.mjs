import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bundle as b } from './helpers.mjs';
import * as core from '../docs/assets/core.js';

test('an empty assessment has no compliance yet, and full implementation gives 100', () => {
  const e0 = core.evaluate(b, core.emptyAssessment());
  assert.equal(e0.overall.compliance, 0); assert.equal(e0.overall.assessed, 0); assert.equal(e0.overall.maturity, null); assert.equal(e0.total, 875);
  const full = core.emptyAssessment();
  for (const id of core.allControls(b)) full.status[id] = 'implemented';
  for (const s of b.corf.subdomains) full.maturity[s.id] = 5;
  const e1 = core.evaluate(b, full);
  assert.equal(e1.overall.compliance, 100); assert.equal(e1.overall.provenCompliance, 0, 'nothing is proven without evidence'); assert.equal(e1.overall.maturity, 5);
  for (const x of e1.baselines) assert.equal(x.compliance, 100);
});

test('a control is in place or it is not: partial and unassessed do not count, not applicable is left out', () => {
  const a = core.emptyAssessment();
  const ids = core.controlsOfArea(b, 'crb:4.1.1');
  a.status[ids[0]] = 'implemented'; a.status[ids[1]] = 'partial'; a.status[ids[2]] = 'not_implemented'; a.status[ids[3]] = 'not_applicable';
  const e = core.evaluate(b, a);
  const area = e.areas.find((x) => x.id === 'crb:4.1.1');
  assert.deepEqual(area.counts, { implemented: 1, partial: 1, not_implemented: 1, not_applicable: 1, unset: ids.length - 4 });
  assert.equal(area.applicable, ids.length - 1); assert.equal(area.assessed, 4);
  assert.equal(area.compliance, Math.round(100 / (ids.length - 1)));
  assert.equal(e.gaps.length, 1); assert.equal(e.gaps[0].id, 'crb:4.1.1'); assert.equal(e.gaps[0].open, 2);
});

test('the overall figure is the average of the domains, not of the controls', () => {
  const a = core.emptyAssessment();
  for (const id of core.controlsOfDomain(b, 'tprm:10')) a.status[id] = 'implemented';
  const e = core.evaluate(b, a);
  assert.equal(e.domains.find((d) => d.id === 'tprm:10').compliance, 100);
  assert.equal(e.overall.compliance, 4, 'one domain of 25, although it holds 2 controls of 875');
  assert.equal(e.baselines.find((x) => x.id === 'tprm').compliance, 8, 'one domain of 13');
});

test('a percentage says 100 only when nothing is left, and 0 only when nothing is done', () => {
  assert.deepEqual([null, 0, 0.001, 0.5, 0.995, 0.9999, 1].map(core.whole), [null, 0, 1, 50, 99, 99, 100]);
});

test('level 3 waits for every applicable control of the sub-domain', () => {
  const a = core.emptyAssessment();
  const ids = core.controlsOfSub(b, 'crb:4.3');
  a.maturity['crb:4.3'] = 4;
  for (const id of ids.slice(1)) a.status[id] = 'implemented';
  let s = core.evaluate(b, a).subMap.get('crb:4.3');
  assert.deepEqual([s.maturity, s.counted, s.held], [4, 2, true]);
  a.status[ids[0]] = 'not_applicable';
  s = core.evaluate(b, a).subMap.get('crb:4.3');
  assert.deepEqual([s.maturity, s.counted, s.held], [4, 4, false], 'a control that does not apply does not hold the level back');
});

test('evidence takes both answers: where it is written down, and what shows that it works', () => {
  assert.equal(core.proven({ design: 'Policy' }), false); assert.equal(core.proven({ design: 'Policy', effect: ' ' }), false); assert.equal(core.proven({ design: 'Policy', effect: 'Report' }), true); assert.equal(core.proven(undefined), false);
});

test('validation drops unknown ids and invalid values', () => {
  const v = core.validateAssessment(b, { status: { 'crb:4.1.1.1': 'implemented', bogus: 'implemented', 'crb:4.1.1.2': 'maybe' }, notes: { 'crb:4.1.1.1': 'x', nope: 'y' }, maturity: { 'crb:4.1': 3, 'crb:4.2': 9, zzz: 2 }, soa: { 'crb:4.1': 'applicable', 'crb:4.2': 'later' }, soaNotes: { 'crb:4.1': 'why' } });
  assert.deepEqual(Object.keys(v.status), ['crb:4.1.1.1']);
  assert.deepEqual(Object.keys(v.notes), ['crb:4.1.1.1']);
  assert.deepEqual(v.maturity, { 'crb:4.1': 3 });
  assert.deepEqual(v.soa, { 'crb:4.1': 'applicable' });
  assert.deepEqual(v.soaNotes, { 'crb:4.1': 'why' });
});

test('validation of the file: evidence, grounds, entity, dates and answers', () => {
  const v = core.validateAssessment(b, {
    evidence: { 'crb:4.1.1.1': { design: 'Policy', effect: '', owner: 5, exempt: 'yes', extra: 'x' }, 'crb:4.1.1.2': { exempt: true }, nope: { design: 'x' }, 'crb:4.1.1.3': 'text' },
    soaGround: { 'crb:4.1': 'service', 'crb:4.2': 'mood' }, why: { 'crb:4.1': 'a', zzz: 'b' }, improve: { 'crb:4.1': '  ' },
    entity: { name: 'N', type: 'shop', year: '1999', assessor: 'A', approved: '2026-02-30', contract: '2026-12-06', other: 'x' }, services: { cloud: 'no', card: 'maybe', x: 'yes' },
  });
  assert.deepEqual(v.evidence, { 'crb:4.1.1.1': { design: 'Policy' }, 'crb:4.1.1.2': { exempt: true } });
  assert.deepEqual(v.soaGround, { 'crb:4.1': 'service' }); assert.deepEqual(v.why, { 'crb:4.1': 'a' }); assert.deepEqual(v.improve, {});
  assert.deepEqual(v.entity, { name: 'N', assessor: 'A', contract: '2026-12-06' }, 'an unknown type, a year of the last century and a day that does not exist are dropped');
  assert.deepEqual(v.services, { cloud: 'no' });
});

test('an assessment saved by the first version still opens', () => {
  const old = { schema: 'sadu/1', status: { 'crb:4.1.1.1': 'implemented' }, notes: { 'crb:4.1.1.1': 'n' }, maturity: { 'crb:4.1': 2 }, soa: { 'crb:8.5': 'not_applicable' }, soaNotes: { 'crb:8.5': 'none' } };
  const v = core.validateAssessment(b, old);
  for (const k of ['status', 'notes', 'maturity', 'soa', 'soaNotes']) assert.deepEqual(v[k], old[k], k);
});

test('a sub-domain excluded in the statement of applicability counts as not applicable', () => {
  const a = core.emptyAssessment();
  a.status['orb:3.1.1.1'] = 'not_implemented'; a.soa['orb:3.1'] = 'not_applicable';
  const e = core.evaluate(b, a);
  const sub = e.subMap.get('orb:3.1');
  assert.equal(sub.counts.not_applicable, sub.total); assert.equal(sub.compliance, null);
  assert.equal(e.gaps.length, 0);
  assert.deepEqual(e.soa, { applicable: 0, not_applicable: 1, unset: 92 });
});

test('maturity is averaged over the sub-domains of a domain, then over the domains', () => {
  const a = core.emptyAssessment();
  const all = (sub) => { for (const id of core.controlsOfSub(b, sub)) a.status[id] = 'implemented'; };
  all('crb:4.2'); all('tprm:3.1');
  a.maturity['crb:4.1'] = 2; a.maturity['crb:4.2'] = 4; a.maturity['tprm:3.1'] = 5;
  const e = core.evaluate(b, a);
  assert.equal(e.domains.find((d) => d.id === 'crb:4').maturity, 3);
  assert.equal(e.baselines.find((x) => x.id === 'crb').maturity, 3);
  assert.equal(e.baselines.find((x) => x.id === 'tprm').maturity, 5);
  assert.equal(e.overall.maturity, 4, 'the average of 3 and 5, one figure for each domain');
});

test('crosswalk resolves references and the reverse lookup derives the other frameworks', () => {
  const cw = core.crosswalkOf(b, '5.7.1');
  assert.ok(cw.iso.some((x) => x.id === 'A.8.24'));
  assert.ok(cw.pci.some((x) => x.id === '3.6'));
  const r = core.reverseLookup(b, 'swift', '4.2');
  assert.ok(r.areas.some((a) => a.id === 'crb:5.6.2'));
  assert.ok(r.derived.pci.includes('8.4'));
  assert.ok(r.derived.iso.includes('A.8.5'));
  assert.equal(core.reverseLookup(b, 'nope', 'x'), null);
  assert.equal(core.crosswalkOf(b, 'crb:99.9.9'), null);
});

test('search finds areas by id and by words in both languages', () => {
  assert.ok(core.searchAreas(b, 'crb:5.6.1').some((a) => a.id === 'crb:5.6.1'));
  assert.ok(core.searchAreas(b, 'phishing').some((a) => a.id === 'crb:4.5.2'));
  assert.ok(core.searchAreas(b, 'الت\u064E\u0651شفير').some((a) => a.id === 'crb:5.7.1'), 'diacritics are folded');
  assert.deepEqual(core.searchAreas(b, 'phishing', { baseline: 'orb' }), []);
  assert.deepEqual(core.searchAreas(b, ''), []);
});

test('normalizeRef accepts the spellings people type', () => {
  assert.equal(core.normalizeRef('ORB 3.1.1'), 'orb:3.1.1');
  assert.equal(core.normalizeRef('4.1.1'), 'crb:4.1.1');
  assert.equal(core.normalizeRef('tprm-10.1.1'), 'tprm:10.1.1');
  assert.equal(core.normalizeRef('crb:5.6'), 'crb:5.6');
});
