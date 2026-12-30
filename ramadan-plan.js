/* The reader verifies pages.json before handing it to this pure planner. */
const RamadanPlan = (() => {
  'use strict';
  function create(manifest) {
    const refs = [null], ends = [], ordinals = new Map(), position = [0];
    for (const {number:page, verses} of manifest.pages) {
      // Only the workload is fractional. Every cut is a real, inclusive ayah end.
      verses.forEach(([n,ayah], j) => {
        ordinals.set(n+':'+ayah, refs.length);
        refs.push(Object.freeze({n,ayah,page}));
        position.push(page-1 + (j+1)/verses.length);
      });
      ends[page] = refs.length-1;
    }
    if (ends[604] !== 6236 || ordinals.size !== 6236) throw Error('Incomplete Mushaf index');

    // Very short custom goals need fewer rakahs. Space them across the month,
    // using consecutive rakahs within each prayer and ending in qiyam 29.
    function spread(slots, count) {
      if (count >= slots.length) return slots;
      const quota = new Map();
      for (let i=0; i<count; i++) {
        const at = count === 1 ? slots.length-1 : Math.round(i*(slots.length-1)/(count-1));
        const row = slots[at].row;
        quota.set(row,(quota.get(row)||0)+1);
      }
      return slots.filter(({row}) => {
        if (!quota.get(row)) return false;
        quota.set(row,quota.get(row)-1);
        return true;
      });
    }

    function cut(from, limit, ideal, tolerance) {
      let best = from, score = Infinity;
      for (let i=from; i<=limit; i++) {
        // Favour surah and page boundaries when close to the desired workload.
        const bonus = refs[i].n !== refs[i+1]?.n ? tolerance : ends[refs[i].page] === i ? tolerance*0.75 : 0;
        const cost = Math.abs(position[i]-ideal)-bonus;
        if (cost < score) { best = i; score = cost; }
        if (position[i] >= ideal+tolerance) break;
      }
      return best;
    }

    function allocate(target, available, fixed) {
      const reserved = new Set(fixed.map(r => r.key));
      const gaps = [];
      let start = 1;
      for (const r of fixed.slice().sort((a,b) => a.from-b.from)) {
        if (start < r.from) gaps.push({from:start,to:r.from-1});
        start = r.to+1;
      }
      if (start <= target) gaps.push({from:start,to:target});
      let left = gaps.reduce((n,r) => n+r.to-r.from+1,0);
      const pages = gaps.reduce((n,r) => n+position[r.to]-position[r.from-1],0);
      const slots = spread(available.filter(s => !reserved.has(s.key)),left);
      const capacity = slots.reduce((n,s) => n+s.weight,0);
      if (slots.length < gaps.length) return 'لا تكفي الركعات الباقية لتوزيع المقاطع غير المقروءة.';
      // Planning safeguard, not a claim about how fast the imam can read.
      if (pages > capacity*1.5) return 'يتطلّب بلوغ الهدف زيادة تتجاوز نصف الورد المعتاد. اختر هدفًا أقرب.';

      const ranges = new Map();
      let g = 0, weight = 0, used = 0;
      slots.forEach(({key,weight:w}, i) => {
        const gap = gaps[g], from = gap.from, count = slots.length-i;
        weight += w;
        const ideal = position[from-1] + pages*weight/capacity - used;
        // Leave at least one verse for every later slot and one slot per gap.
        const limit = Math.min(gap.to,from+left-count);
        const to = count === gaps.length-g ? gap.to : cut(from,limit,ideal,Math.min(0.15,pages/capacity*0.15));
        ranges.set(key,{key,from,to,done:false});
        left -= to-from+1;
        used += position[to]-position[from-1];
        if (to === gap.to) g++;
        else gap.from = to+1;
      });
      return ranges;
    }

    function build({start, target=6236, friday=false, confirmed=[], skip=[], first='1:t'}) {
      const rows = [], slots = [], done = new Map();
      let remaining = target;
      function result(reason='', ranges=new Map()) {
        for (const {key,row} of slots) {
          const item = done.get(key) || ranges.get(key);
          if (item) row.items.push(item);
        }
        return {rows, impossible:!!reason, remaining, reason};
      }
      const day = new Date(start+'T00:00:00Z');
      if (!Number.isInteger(target) || target<1 || target>6236 || !Number.isFinite(+day) ||
          day.toISOString().slice(0,10)!==start) return result('تحقّق من بداية الشهر وموضع نهاية القراءة.');
      const skipped = new Set(skip);
      let active = false;
      function prayer(night,kind,count,weight,locked=false) {
        const key = night+':'+kind;
        if (key === first) active = true;
        const row = {night,kind,key,locked,items:[]};
        rows.push(row);
        for (let r=1; r<=count; r++) {
          slots.push({row,key:key+':'+r,weight,available:active && !locked && !skipped.has(key)});
        }
      }
      for (let n=1; n<=29; n++) {
        prayer(n,'t',8,n<=20 ? 2 : 1.4);
        if (n>=21) prayer(n,'q',4,4);
        if (n<29) prayer(n,'f',2,1,friday && (day.getUTCDay()+n-1)%7===5);
      }
      const byKey = new Map(slots.map(s => [s.key,s]));
      let pinned = 0;
      for (const [i,{key,from,to}] of confirmed.entries()) {
        if (!byKey.has(key) || done.has(key) || !Number.isInteger(from) || !Number.isInteger(to) ||
            from<1 || to<from || to>target) return result('تحقّق من مطابقة الهدف للقراءات المؤكدة.');
        done.set(key,{key,from,to,done:true});
        if (!byKey.get(key).available) pinned = i+1;
      }
      let end = 0;
      for (const r of [...done.values()].sort((a,b) => a.from-b.from)) {
        if (r.from<=end) return result('تتداخل بعض القراءات المؤكدة. راجع الخطة.');
        remaining -= r.to-r.from+1;
        end = r.to;
      }
      if (!remaining) return result();
      if (!active || skipped.has('29:q')) return result('انتهى وقت الخطة قبل تأكيد جميع المقاطع في قيام ليلة ٢٩.');
      const available = slots.filter(s => s.available);
      // Replay only changes to the allocation. Appending a confirmation in any
      // order to a matching plan changes its done flag, never another range.
      for (;;) {
        const ranges = allocate(target,available,confirmed.slice(0,pinned));
        if (typeof ranges === 'string') {
          if (pinned === confirmed.length) return result(ranges);
          pinned = confirmed.length;
          continue;
        }
        while (pinned < confirmed.length) {
          const {key,from,to} = confirmed[pinned], r = ranges.get(key);
          if (r?.from !== from || r.to !== to) break;
          pinned++;
        }
        if (pinned === confirmed.length) return result('',ranges);
        pinned++;
      }
    }
    return Object.freeze({
      ref:i => Number.isInteger(i) && i>0 ? refs[i] : undefined,
      index:(s,a) => ordinals.get(s+':'+a),
      pageEnd:p => Number.isInteger(p) ? ends[p] : undefined,
      build
    });
  }
  return Object.freeze({create});
})();
if (typeof module !== 'undefined' && module.exports) module.exports = RamadanPlan;
