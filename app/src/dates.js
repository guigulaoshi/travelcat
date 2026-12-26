// 行程日期怎么算：行程页（默认打开哪天）和 scripts/weather.mjs（取哪天的天气）共用这一份

/** 行程里的日期是 MM/DD：第一天取 startDate 的年份，没写就取离今天最近、还没过完的那一年；跨年自动加一 */
export function fullDates(trip, today = new Date()) {
  const days = trip.days || [];
  const md = d => String(d.date).match(/(\d{1,2})\/(\d{1,2})/);
  const first = days.length ? md(days[0]) : null;
  if (!first) return [];
  let year;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trip.startDate || '')) year = Number(trip.startDate.slice(0, 4));
  else {
    const todayUtc = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
    const span = days.length + 1;
    year = today.getFullYear() - 1;
    while (Date.UTC(year, Number(first[1]) - 1, Number(first[2])) + span * 86400000 < todayUtc) year += 1;
  }
  let prevMonth = 0;
  return days.map(d => {
    const m = md(d);
    if (!m) return null;
    const month = Number(m[1]);
    if (prevMonth && month < prevMonth) year += 1;
    prevMonth = month;
    return `${year}-${String(month).padStart(2, '0')}-${String(Number(m[2])).padStart(2, '0')}`;
  });
}

/** 本机时区的日期 YYYY-MM-DD（不用 UTC：西边的傍晚会跳到明天） */
export const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** 没有记住看哪天时打开第几天：今天在行程里就是今天（按本机日期），否则第一天 */
export function defaultDay(trip, now = new Date()) {
  return Math.max(0, fullDates(trip, now).indexOf(localDay(now)));
}
