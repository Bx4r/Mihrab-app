'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const plan = require('../ramadan-plan.js').create(require('../quran/pages.json'));

test('Ramadan uses complete ayahs through qiyam 29, preserving confirmations on catch-up', () => {
  const settings = {start:'2027-02-08', target:6236, friday:true};
  const items = p => p.rows.flatMap(r => r.items);
  function check(p, target, ordered=true) {
    assert.equal(p.impossible, false, p.reason);
    const ranges = items(p);
    if (!ordered) ranges.sort((a,b) => a.from-b.from);
    let next = 1;
    for (const item of ranges) {
      assert.equal(item.from, next);
      assert.ok(item.to >= item.from && plan.ref(item.to));
      next = item.to + 1;
    }
    assert.equal(next, target + 1);
    assert.equal(p.rows.at(-1).key, '29:q');
    assert.equal(p.rows.at(-1).items.at(-1).to, target);
  }
  const full = plan.build(settings);
  check(full, 6236);
  assert.equal(full.remaining, 6236);
  assert.deepEqual(plan.ref(plan.pageEnd(604)), {n:114, ayah:6, page:604});
  assert.deepEqual(full.rows.filter(r => r.locked).map(r => r.key), ['5:f','12:f','19:f','26:f']);
  for (const r of full.rows) {
    assert.equal(r.items.length, r.locked ? 0 : {t:8, q:4, f:2}[r.kind]);
    if (r.kind === 'q') assert.ok(r.night >= 21);
    if (r.kind === 'f') assert.ok(r.night < 29);
  }
  for (const target of [plan.index(18,36), plan.pageEnd(1)]) {
    check(plan.build({...settings, target, friday:false}), target);
  }
  const confirmed = [full.rows[0].items[4], full.rows[0].items[0]];
  const layout = p => items(p).map(({key,from,to}) => [key,from,to]);
  assert.deepEqual(layout(plan.build({...settings,confirmed})), layout(full));
  const changed = {...settings, confirmed, skip:['1:t','1:f'], first:'2:t'};
  const catchup = plan.build(changed);
  check(catchup, 6236, false);
  assert.equal(catchup.rows[0].items.length, 2);
  assert.equal(catchup.remaining, 6236-confirmed.reduce((n,r) => n+r.to-r.from+1,0));
  const later = items(catchup).find(i => i.key === '2:t:3');
  const updated = plan.build({...changed,confirmed:[...confirmed,later]});
  assert.deepEqual(layout(updated), layout(catchup));
  assert.equal(items(updated).filter(i => i.done).length, 3);
  for (const first of ['28:t','29:f','30:t']) {
    const late = plan.build({...settings, first});
    assert.ok(late.impossible && late.reason && late.remaining === 6236);
  }
});
