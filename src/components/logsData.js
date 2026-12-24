/** Pure helpers for the Logs timeline: levels, days, time slices and repeated lines. */

export const levelOf = (log) => (log.level || 'INFO').toUpperCase();

const HOUR = 3600000;

const dayStart = (ms) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d; };

export const clock = (ts) => new Date(ts).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

export const fmtFull = (ts) => new Date(ts).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit' });

export const dayName = (ms) => {
  const days = Math.round((dayStart(Date.now()) - dayStart(ms)) / (24 * HOUR));
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return new Date(ms).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
};

/** One line a person can paste into a message: time, level, text. */
export const lineOf = (log) => `${new Date(log.timestamp).toISOString()} ${levelOf(log)} ${log.message}`;

/** "Cycle completed with errors: no readings" reads as a headline and its detail. */
export const splitMessage = (message) => {
  const m = /^(.{8,90}?)(?:: | — )(.+)$/s.exec(message);
  return m ? [m[1], m[2]] : [message, ''];
};

const shortDate = (d) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

/** Slices of the chosen range, oldest first, each with its entries counted by level. */
export const sliceTime = (logs, rangeKey, hours, now = Date.now()) => {
  const oldest = logs.length ? new Date(logs[logs.length - 1].timestamp).getTime() : now;
  const from = hours ? now - hours * HOUR : oldest;
  const unit = rangeKey === '1h' ? 'ten' : rangeKey === '6h' ? 'hour' : rangeKey === '24h' ? 'two'
    : now - from > 45 * 24 * HOUR ? 'week' : 'day';
  const d = new Date(from);
  if (unit === 'ten') d.setMinutes(Math.floor(d.getMinutes() / 10) * 10, 0, 0);
  else if (unit === 'hour') d.setMinutes(0, 0, 0);
  else if (unit === 'two') d.setHours(Math.floor(d.getHours() / 2) * 2, 0, 0, 0);
  else d.setHours(0, 0, 0, 0);
  const slices = [];
  while (d.getTime() <= now && slices.length < 120) {
    const start = d.getTime();
    if (unit === 'ten') d.setMinutes(d.getMinutes() + 10);
    else if (unit === 'hour') d.setTime(start + HOUR);
    else if (unit === 'two') d.setTime(start + 2 * HOUR);
    else d.setDate(d.getDate() + (unit === 'week' ? 7 : 1));
    const at = new Date(start);
    let label = shortDate(at);
    let long = label;
    if (unit === 'day') { label = at.toLocaleDateString('en-US', { weekday: 'short' }); long = shortDate(at); }
    if (unit === 'week') long = `the week of ${label}`;
    if (unit === 'ten' || unit === 'hour' || unit === 'two') {
      label = unit === 'ten' ? clock(start).replace(/ [AP]M/, '') : clock(start).replace(':00', '');
      long = `${clock(start)} to ${clock(d.getTime())}`;
    }
    slices.push({ start, end: d.getTime(), label, long, ERROR: 0, WARNING: 0, INFO: 0, total: 0 });
  }
  logs.forEach((log) => {
    const t = new Date(log.timestamp).getTime();
    const s = slices.find((x) => t >= x.start && t < x.end);
    if (!s) return;
    const level = levelOf(log);
    s[level === 'ERROR' || level === 'WARNING' ? level : 'INFO'] += 1;
    s.total += 1;
  });
  return slices;
};

/** Newest-first logs as days, with a message repeated back to back folded into one entry. */
export const groupByDay = (logs) => {
  const days = [];
  logs.forEach((log) => {
    const t = new Date(log.timestamp).getTime();
    const key = dayStart(t).getTime();
    let day = days[days.length - 1];
    if (!day || day.key !== key) { day = { key, runs: [], count: 0 }; days.push(day); }
    day.count += 1;
    const run = day.runs[day.runs.length - 1];
    if (run && run.items[0].message === log.message && levelOf(run.items[0]) === levelOf(log)) run.items.push(log);
    else day.runs.push({ items: [log] });
  });
  // Named by the oldest entry, so a refresh that adds a newer repeat keeps it open.
  days.forEach((day) => day.runs.forEach((run) => {
    const first = run.items[run.items.length - 1];
    run.id = `${day.key}-${first.unix_timestamp ?? first.timestamp}-${levelOf(first)}-${first.message.length}`;
  }));
  return days;
};
