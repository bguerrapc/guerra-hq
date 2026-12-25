/* Guerra HQ — calendar files (.ics, RFC 5545). The simple, service-free way to exchange appointments with any calendar.
 * Export writes local ("floating") times. Import turns other time zones into this device's local time. */
(() => {
  const U = HQ.util, S = HQ.store;
  const I = (HQ.ics = {});
  const escT = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
  const unT = (s) => String(s || '').replace(/\\([nN,;\\])/g, (_, c) => (c === 'n' || c === 'N' ? '\n' : c));
  const d8 = (d) => d.replace(/-/g, '');
  const enc = new TextEncoder();
  const fold = (l) => { let out = '', n = 0; for (const ch of l) { const w = enc.encode(ch).length; if (n + w > 73) { out += '\r\n '; n = 1; } out += ch; n += w; } return out; };

  I.export = (events = S.live('event').filter((e) => !e.archived)) => {
    const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
    const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Guerra HQ//2.0//EN', 'CALSCALE:GREGORIAN'];
    for (const e of events) {
      const timed = !e.allDay && e.start; const dt = (d, hm) => (timed ? `:${d8(d)}T${hm.replace(':', '')}00` : `;VALUE=DATE:${d8(d)}`);
      L.push('BEGIN:VEVENT', `UID:${escT(e.icsUid || e.id + '@guerra-hq')}`, 'DTSTAMP:' + stamp, 'DTSTART' + dt(e.date, e.start));
      if (timed && e.end) L.push('DTEND' + dt(e.date, e.end));
      if (!timed) L.push('DTEND' + dt(U.addDays(e.date, 1)));
      if (e.recur && e.recur.freq) L.push(`RRULE:FREQ=${e.recur.freq.toUpperCase()};INTERVAL=${e.recur.interval || 1}${e.recur.until ? `;UNTIL=${d8(e.recur.until)}${timed ? 'T235959' : ''}` : ''}`);
      for (const x of e.skip || []) L.push('EXDATE' + dt(x, e.start));
      L.push('SUMMARY:' + escT(e.title)); if (e.location) L.push('LOCATION:' + escT(e.location)); if (e.notes) L.push('DESCRIPTION:' + escT(e.notes));
      if (e.remindMin !== '' && e.remindMin != null) L.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + escT(e.title), `TRIGGER:-PT${Number(e.remindMin)}M`, 'END:VALARM');
      L.push('END:VEVENT');
    }
    return [...L, 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
  };

  /* A wall-clock time in an IANA zone → the instant it names. */
  const inZone = (y, m, d, h, mi, tz) => {
    const want = Date.UTC(y, m - 1, d, h, mi); let t = want;
    const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' });
    for (let i = 0; i < 3; i++) { const p = Object.fromEntries(f.formatToParts(new Date(t)).map((x) => [x.type, +x.value])); t += want - Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute); }
    return new Date(t);
  };
  const when = (v, par) => {
    const m = String(v).match(/^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)?(Z)?)?$/); if (!m) return null;
    if (!m[4]) { const date = `${m[1]}-${m[2]}-${m[3]}`; return U.isDate(date) ? { date, time: '' } : null; }
    let x = null, odd = '';
    if (m[7]) x = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]));
    else if (par.TZID) { try { x = inZone(+m[1], +m[2], +m[3], +m[4], +m[5], par.TZID); } catch { odd = par.TZID; } }
    if (!x) x = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
    return isNaN(x) ? null : { date: U.dstr(x), time: `${String(x.getHours()).padStart(2, '0')}:${String(x.getMinutes()).padStart(2, '0')}`, odd };
  };

  /* Text → { events, simplified, unreadable }. Nothing is saved here. */
  I.parse = (text) => {
    if (!/BEGIN:VCALENDAR/i.test(text)) throw new HQ.ValidationError('That is not a calendar file (.ics).');
    const lines = text.replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n');
    const raw = []; let cur = null, depth = 0;
    for (const l of lines) {
      if (/^BEGIN:VEVENT$/i.test(l)) { cur = { ex: [] }; depth = 0; continue; }
      if (/^END:VEVENT$/i.test(l)) { if (cur) raw.push(cur); cur = null; continue; }
      if (!cur) continue;
      if (/^BEGIN:/i.test(l)) { depth++; continue; } if (/^END:/i.test(l)) { depth--; continue; }
      const m = l.match(/^([A-Za-z-]+)((?:;[^:;="]+=(?:"[^"]*"|[^:;"]*))*):(.*)$/); if (!m || depth) continue;
      const k = m[1].toUpperCase(), par = Object.fromEntries([...m[2].matchAll(/;([^=;]+)=(?:"([^"]*)"|([^;:]*))/g)].map((p) => [p[1].toUpperCase(), p[2] ?? p[3]]));
      if (k === 'EXDATE') cur.ex.push(...m[3].split(',').map((v) => when(v, par))); else if (!cur[k]) cur[k] = { v: m[3], par };
    }
    const events = []; let simplified = 0, unreadable = 0; const masters = new Map();
    for (const r of raw.sort((a, b) => !!a['RECURRENCE-ID'] - !!b['RECURRENCE-ID'])) {
      if (r.STATUS && /CANCELLED/i.test(r.STATUS.v)) continue;
      const a = r.DTSTART && when(r.DTSTART.v, r.DTSTART.par); if (!a) { unreadable++; continue; }
      const b = r.DTEND && when(r.DTEND.v, r.DTEND.par); const notes = [unT(r.DESCRIPTION && r.DESCRIPTION.v).slice(0, 5000)]; let recur = null, simple = false;
      const uid = (r.UID ? r.UID.v : '').slice(0, 300);
      if (a.odd) { notes.push(`(Time zone “${a.odd}” was not recognised; the time is as written.)`); simple = true; }
      if (r.RRULE) {
        const p = Object.fromEntries(r.RRULE.v.split(';').map((x) => x.split('='))); const freq = String(p.FREQ || '').toLowerCase(); const n = Math.max(1, +p.INTERVAL || 1);
        const wd = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'][U.parseD(a.date).getDay()];
        const plain = ['daily', 'weekly', 'monthly', 'yearly'].includes(freq) && !['BYSETPOS', 'BYWEEKNO', 'BYYEARDAY', 'BYHOUR'].some((k) => p[k])
          && (!p.BYDAY || (freq === 'weekly' && p.BYDAY === wd)) && (!p.BYMONTHDAY || +p.BYMONTHDAY === +a.date.slice(8)) && (!p.BYMONTH || (freq === 'yearly' && +p.BYMONTH === +a.date.slice(5, 7)));
        if (plain) {
          let until = p.UNTIL ? (when(p.UNTIL, {}) || {}).date || '' : '';
          if (p.COUNT) { const k = (Math.max(1, +p.COUNT) - 1) * n; until = freq === 'daily' ? U.addDays(a.date, k) : freq === 'weekly' ? U.addDays(a.date, 7 * k) : U.addMonths(a.date, freq === 'yearly' ? 12 * k : k); }
          recur = { freq, interval: n, until };
        } else { notes.push(`(Repeats in a way Headquarters cannot follow: ${r.RRULE.v}. Only the first date was added.)`); simple = true; }
      }
      let end = b && b.time && a.time && b.date === a.date && b.time >= a.time ? b.time : '';
      if (b && b.date > a.date) {
        const last = a.time ? b.date : U.addDays(b.date, -1);
        if (last > a.date) { if (!recur && !r.RRULE) recur = { freq: 'daily', interval: 1, until: last }; else { notes.push(`(Lasts until ${last}.)`); simple = true; } }
        if (a.time) { notes.push(`(Ends ${b.date} ${b.time}.)`); end = ''; }
      }
      const ev = { id: U.uid(), type: 'event', title: unT(r.SUMMARY && r.SUMMARY.v).trim().slice(0, 200) || '(no title)', date: a.date, allDay: !a.time, start: a.time, end, kind: 'appointment', location: unT(r.LOCATION && r.LOCATION.v).slice(0, 300), notes: notes.filter(Boolean).join('\n'), recur, skip: r.ex.filter(Boolean).map((x) => x.date), remindMin: '', checklistId: '', icsUid: uid, tags: [], archived: false, deleted: false };
      if (r['RECURRENCE-ID']) { const o = when(r['RECURRENCE-ID'].v, r['RECURRENCE-ID'].par); const m = masters.get(uid); if (o && m) m.skip.push(o.date); ev.icsUid = `${uid}#${r['RECURRENCE-ID'].v}`; } else masters.set(uid, ev);
      if (simple) simplified++; events.push(ev);
    }
    const have = new Set(S.live('event').map((e) => e.icsUid || e.id + '@guerra-hq'));
    return { events: events.filter((e) => !e.icsUid || !have.has(e.icsUid)), already: events.filter((e) => e.icsUid && have.has(e.icsUid)).length, simplified, unreadable };
  };
})();
