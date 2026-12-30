/* The local Umm al-Qura calendar is a forecast. Only the imam sets an override. */
const RamadanTime = (() => {
  'use strict';
  const DAY = 86400000, RIYADH = 10800000;
  const civilDay = ms => Math.floor((ms + RIYADH) / DAY);
  const iso = day => new Date(day * DAY).toISOString().slice(0, 10);
  const defaults = new Map();
  let calendar;
  try {
    const fmt = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
      timeZone:'Asia/Riyadh', year:'numeric', month:'numeric', day:'numeric'
    });
    if (fmt.resolvedOptions().calendar === 'islamic-umalqura' && fmt.formatToParts) calendar = fmt;
  } catch (_) { /* Keep manual dates usable without this calendar. */ }

  function hijriKey(day) {
    const parts = {};
    for (const p of calendar.formatToParts(day * DAY)) parts[p.type] = Number(p.value);
    return parts.year * 10000 + parts.month * 100 + parts.day;
  }
  function validYear(y) { return Number.isInteger(y) && y >= 1000 && y <= 9999; }

  function forYear(year) {
    if (!calendar || !validYear(year)) return null;
    if (defaults.has(year)) return defaults.get(year);
    try {
      // Invert the device calendar once per season, without approximating lunar months.
      const first = year * 10000 + 901;
      let lo = Date.UTC(1000, 0, 1) / DAY, hi = Date.UTC(9999, 11, 31) / DAY;
      while (lo < hi) {
        const mid = Math.floor((lo + hi) / 2);
        if (hijriKey(mid) < first) lo = mid + 1;
        else hi = mid;
      }
      if (hijriKey(lo) !== first) return null;
      const length = hijriKey(lo + 29) === first + 29 ? 30 : 29;
      if (hijriKey(lo + length) !== year * 10000 + 1001) return null;
      const result = Object.freeze({year, start:iso(lo), length});
      defaults.set(year, result);
      return result;
    } catch (_) { return null; }
  }

  function validOverride(value) {
    if (!value || !validYear(value.year) || ![29, 30].includes(value.length) ||
        typeof value.start !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value.start)) return false;
    const start = Date.parse(value.start);
    if (!Number.isFinite(start) || iso(start / DAY) !== value.start) return false;
    const base = forYear(value.year);
    return !base || Math.abs(start - Date.parse(base.start)) <= 2 * DAY;
  }

  function resolve({now = Date.now(), maghrib, fajr, override} = {}) {
    const today = civilDay(now);
    let year = null;
    if (calendar && Number.isFinite(now)) {
      try { year = Math.floor(hijriKey(today) / 10000) || null; } catch (_) {}
    }
    const manual = validOverride(override) && (!year || override.year === year);
    const season = manual ? override : forYear(year);
    const sameDay = ms => Number.isFinite(ms) && civilDay(ms) === today;
    const missingMaghrib = !sameDay(maghrib), missingFajr = !sameDay(fajr);
    const sunset = !missingMaghrib && now >= maghrib;
    const status = {
      year:season?.year ?? year, start:season?.start ?? null, length:season?.length ?? null,
      phase:'unknown', night:0, afterFajr:!missingFajr && now >= fajr && !sunset,
      manual, estimated:!manual || missingMaghrib || missingFajr, missingMaghrib, missingFajr
    };
    if (!season || !Number.isFinite(now)) return status;
    // Without today's Maghrib, keep the civil date and flag the uncertainty.
    const day = today - Date.parse(season.start) / DAY;
    const night = day + 1 + Number(sunset);
    if (day < -1) status.phase = 'before';
    else if (night === 0) status.phase = 'eve';
    else if (night > season.length) status.phase = 'after';
    else { status.phase = 'active'; status.night = night; }
    return status;
  }
  return {forYear, validOverride, resolve};
})();
