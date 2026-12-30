'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const code = fs.readFileSync(path.join(__dirname, '../ramadan-time.js'), 'utf8');
const load = Intl => vm.runInNewContext(code + '\nRamadanTime', {Intl});

test('Ramadan starts at the supplied Riyadh Maghrib, honors 29/30 days and manual dates offline', () => {
  const calendar = load(Intl);
  const at = (date, clock, override = null, api = calendar) => {
    const time = h => Date.parse(date + 'T' + h + ':00+03:00');
    return api.resolve({now:time(clock), fajr:time('05:00'), maghrib:time('18:00'), override});
  };
  const defaults = calendar.forYear(1448);
  assert.equal(defaults.start, '2027-02-08');
  assert.equal(defaults.length, 29);
  assert.equal(at('2027-02-06', '18:00').phase, 'before');
  assert.equal(at('2027-02-07', '17:59').phase, 'eve');
  assert.equal(at('2027-02-07', '18:00').night, 1);
  assert.equal(at('2027-02-08', '00:01').night, 1);
  assert.equal(at('2027-02-08', '04:59').afterFajr, false);
  assert.equal(at('2027-02-08', '05:00').afterFajr, true);
  assert.equal(at('2027-02-08', '18:00').afterFajr, false);
  assert.equal(at('2027-03-07', '18:00').night, 29);
  assert.equal(at('2027-03-08', '17:59').night, 29);
  assert.equal(at('2027-03-08', '18:00').phase, 'after');

  const manual = {year:1448, start:'2027-02-09', length:30};
  assert.equal(calendar.validOverride({...manual, start:'2027-02-11'}), false);
  assert.equal(at('2027-02-07', '18:00', manual).phase, 'before');
  assert.equal(at('2027-02-08', '18:00', manual).night, 1);
  assert.equal(at('2027-03-09', '18:00', manual).night, 30);
  assert.equal(at('2027-03-10', '18:00', manual).phase, 'after');
  assert.equal(at('2027-09-01', '12:00', manual).year, 1449);
  const unsupported = load(undefined);
  assert.equal(unsupported.validOverride({...manual, start:'2027-02-29'}), false);
  assert.equal(at('2027-02-08', '18:00', null, unsupported).phase, 'unknown');
  assert.equal(at('2027-02-08', '18:00', manual, unsupported).night, 1);
  const untimed = unsupported.resolve({now:Date.parse('2027-02-08T19:00:00+03:00'), override:manual});
  assert.equal(untimed.phase, 'eve');
  assert.equal(untimed.estimated, true);
  assert.equal(untimed.afterFajr, false);
});
