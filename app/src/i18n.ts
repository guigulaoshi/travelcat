// 界面文字中英双语：?lang=zh|en > CatBox 外壳 postMessage > 本域 localStorage（catbox.lang） > 浏览器语言（zh 开头用中文，其余英文） > 兜底 en
import { useSyncExternalStore } from 'react';

export type Lang = 'zh' | 'en';

const zh = {
  'tab.itinerary': '行程',
  'tab.bookings': '预订',
  'tab.checklist': '清单',
  'tab.budget': '预算',
  'tabs.aria': '旅行模块',
  'load.failed': '没读到行程数据',
  'load.fetchFailed': '读取 trip.json 失败（{status}）',
  'print.title': '保存 / 打印 PDF',
  'print.page': '打印这一页',
  'print.all': '打印全部（随身带）',
  'print.days': '每日行程',
  'print.emergency': '紧急联系',
  'print.generated': '打印于 {date}',
  'stat.budget': '预计花费',
  'stat.bookings': '预订进度',
  'stat.todo': '待办 {n}',
  'stat.checklist': '行前清单',
  'stat.done': '{done}/{total} 完成',
  'tab.todoAria': '{n} 项待办',
  'footer.updated': '{title} · 更新于 {date}',
  'footer.brand': 'CatBox 旅行模板',
  'budget.total': '预计总预算',
  'budget.paid': '已支付',
  'budget.booked': '已订待付',
  'budget.onsite': '现场/待购',
  'budget.estimate': '估算',
  'budget.items': '费用分项明细',
  'book.filterAria': '按预订状态筛选',
  'book.all': '全部 {n}',
  'book.todo': '待办 {n}',
  'book.booked': '已订 {n}',
  'book.date': '日期',
  'book.plan': '预订安排',
  'book.pass': '凭证',
  'book.copyConf': '复制确认号',
  'book.less': '收起',
  'book.more': '详情',
  'book.cancel': '退改：{text}',
  'book.outside': '行程外的预订',
  'book.scrollHint': '左右滑动查看跨天预订',
  'check.progress': '行前准备进度',
  'check.count': '已完成 {done} / {total} 项（{pct}%）',
  'check.showAll': '显示全部',
  'check.onlyTodo': '只看未完成',
  'check.reset': '重置勾选状态',
  'check.emergency': '紧急联系',
  'wd.0': '日', 'wd.1': '一', 'wd.2': '二', 'wd.3': '三', 'wd.4': '四', 'wd.5': '五', 'wd.6': '六',
  'mode.drive': '开车', 'mode.walk': '步行', 'mode.subway': '地铁', 'mode.shuttle': '接驳车', 'mode.flight': '飞行',
  'kind.act': '活动', 'kind.travel': '路上', 'kind.buffer': '缓冲', 'kind.free': '自由',
  'time.nextDay': '次日 {t}',
  'time.min': '{n}分',
  'time.hour': '{h}小时',
  'time.hourMin': '{h}小时{m}分',
  'map.optPin': '备',
  'map.opt': '备选：{name}',
  'cal.aria': '行程日历',
  'slider.aria': '拖动查看这一天行程',
  'play.pause': '暂停',
  'play.play': '播放',
  'play.all': '全天',
  'map.aria': '{date} 路线地图',
  'map.failed': '地图加载失败（需要联网），下方时间轴仍可查看。',
  'day.optionsAria': '当天备选',
  'day.schedule': '当天安排',
  'wx.clear': '晴',
  'wx.partly': '晴间多云',
  'wx.cloudy': '多云',
  'wx.fog': '雾',
  'wx.drizzle': '小雨',
  'wx.rain': '雨',
  'wx.snow': '雪',
  'wx.storm': '雷雨',
  'wx.pop': '降水 {n}%',
  'wx.rainMm': '{n} mm',
  'wx.snowCm': '雪 {n} cm',
  'wx.updated': '{date} 预报',
  'qr.loading': '生成二维码中…',
  'qr.failed': '二维码生成失败',
  'qr.close': '关闭凭证',
  'qr.openPdf': '打开 PDF 原件',
  'qr.copied': '已复制',
  'qr.copy': '复制',
  'book.qr': '二维码',
  'map.hint': '点地点看详情 · 双指捏合缩放',
  'place.openTitle': '{name}（点开看详情）',
  'place.aria': '{name} 详情',
  'place.close': '关闭地点详情',
  'place.nav': '导航',
  'place.openMap': '在 Google 地图里看',
  'day.googleMaps': 'Google 地图导航',
  'day.navigateTo': '用 Google 地图导航至{name}',
  'place.zoom': '放大到这里',
  'place.today': '{date} 在这里',
  'place.bookings': '相关预订',
  'place.conf': '确认号',
  'place.price': '价格',
  'place.cancel': '退改',
  'place.qrCount': '入场二维码 · 共 {n} 张（点开全屏扫码）',
  'place.passCount': '电子凭证 · 共 {n} 张（点开全屏扫码）',
  'place.empty': '这里暂时没有预订和安排。',
  'qr.show': '全屏出示：{label}',
  'qr.switch': '切换凭证',
  'qr.page': '第 {i} / {n} 张',
  'qr.prev': '上一张',
  'qr.next': '下一张',
} as const;

export type Key = keyof typeof zh;

const en: Record<Key, string> = {
  'tab.itinerary': 'Itinerary',
  'tab.bookings': 'Bookings',
  'tab.checklist': 'Checklist',
  'tab.budget': 'Budget',
  'tabs.aria': 'Trip sections',
  'load.failed': 'Could not load the trip',
  'load.fetchFailed': 'Failed to read trip.json ({status})',
  'print.title': 'Save / print as PDF',
  'print.page': 'Print this page',
  'print.all': 'Print everything (to carry)',
  'print.days': 'Day by day',
  'print.emergency': 'Emergency contacts',
  'print.generated': 'Printed {date}',
  'stat.budget': 'Est. cost',
  'stat.bookings': 'Booked',
  'stat.todo': '{n} to do',
  'stat.checklist': 'Checklist',
  'stat.done': '{done}/{total} done',
  'tab.todoAria': '{n} to do',
  'footer.updated': '{title} · updated {date}',
  'footer.brand': 'CatBox Trip Planner',
  'budget.total': 'Estimated total',
  'budget.paid': 'Paid',
  'budget.booked': 'Booked, unpaid',
  'budget.onsite': 'Pay on site',
  'budget.estimate': 'Estimate',
  'budget.items': 'Cost breakdown',
  'book.filterAria': 'Filter by booking status',
  'book.all': 'All {n}',
  'book.todo': 'To do {n}',
  'book.booked': 'Booked {n}',
  'book.date': 'Date',
  'book.plan': 'Bookings',
  'book.pass': 'Pass',
  'book.copyConf': 'Copy confirmation number',
  'book.less': 'Less',
  'book.more': 'Details',
  'book.cancel': 'Cancellation: {text}',
  'book.outside': 'Bookings outside the trip days',
  'book.scrollHint': 'Swipe for multi-day bookings',
  'check.progress': 'Trip prep',
  'check.count': '{done} of {total} done ({pct}%)',
  'check.showAll': 'Show all',
  'check.onlyTodo': 'Only unfinished',
  'check.reset': 'Reset checkmarks',
  'check.emergency': 'Emergency contacts',
  'wd.0': 'S', 'wd.1': 'M', 'wd.2': 'T', 'wd.3': 'W', 'wd.4': 'T', 'wd.5': 'F', 'wd.6': 'S',
  'mode.drive': 'Drive', 'mode.walk': 'Walk', 'mode.subway': 'Subway', 'mode.shuttle': 'Shuttle', 'mode.flight': 'Flight',
  'kind.act': 'Activity', 'kind.travel': 'Transit', 'kind.buffer': 'Buffer', 'kind.free': 'Free',
  'time.nextDay': '+1d {t}',
  'time.min': '{n} min',
  'time.hour': '{h}h',
  'time.hourMin': '{h}h {m}m',
  'map.optPin': 'Alt',
  'map.opt': 'Option: {name}',
  'cal.aria': 'Trip calendar',
  'slider.aria': 'Drag to scrub through the day',
  'play.pause': 'Pause',
  'play.play': 'Play',
  'play.all': 'Whole day',
  'map.aria': 'Route map for {date}',
  'map.failed': 'Map failed to load (needs internet). The timeline below still works.',
  'day.optionsAria': 'Options for the day',
  'day.schedule': 'Schedule',
  'wx.clear': 'Clear',
  'wx.partly': 'Partly cloudy',
  'wx.cloudy': 'Cloudy',
  'wx.fog': 'Fog',
  'wx.drizzle': 'Drizzle',
  'wx.rain': 'Rain',
  'wx.snow': 'Snow',
  'wx.storm': 'Storms',
  'wx.pop': 'Precip {n}%',
  'wx.rainMm': '{n} mm',
  'wx.snowCm': 'Snow {n} cm',
  'wx.updated': 'Forecast {date}',
  'qr.loading': 'Generating QR code…',
  'qr.failed': 'Failed to generate QR code',
  'qr.close': 'Close pass',
  'qr.openPdf': 'Open original PDF',
  'qr.copied': 'Copied',
  'qr.copy': 'Copy',
  'book.qr': 'QR',
  'map.hint': 'Tap a place for details · pinch to zoom',
  'place.openTitle': '{name} (tap for details)',
  'place.aria': '{name} details',
  'place.close': 'Close place details',
  'place.nav': 'Directions',
  'place.openMap': 'View on Google Maps',
  'day.googleMaps': 'Google Maps',
  'day.navigateTo': 'Navigate to {name} with Google Maps',
  'place.zoom': 'Zoom here',
  'place.today': 'Here on {date}',
  'place.bookings': 'Related bookings',
  'place.conf': 'Confirmation',
  'place.price': 'Price',
  'place.cancel': 'Cancellation',
  'place.qrCount': 'Entry QR · {n} (tap for full screen)',
  'place.passCount': 'Passes · {n} (tap for full screen)',
  'place.empty': 'No bookings or plans here yet.',
  'qr.show': 'Show full screen: {label}',
  'qr.switch': 'Switch pass',
  'qr.page': '{i} of {n}',
  'qr.prev': 'Prev',
  'qr.next': 'Next',
};

const DICT: Record<Lang, Record<Key, string>> = { zh, en };
const STORE_KEY = 'catbox.lang';
const norm = (v: unknown): Lang | '' => (v === 'zh' || v === 'en' ? v : '');

function initial(): Lang {
  const q = norm(new URLSearchParams(window.location.search).get('lang'));
  if (q) return q;
  let saved: Lang | '' = '';
  try { saved = norm(localStorage.getItem(STORE_KEY)); } catch {}
  if (saved) return saved;
  return typeof navigator !== 'undefined' && /^zh/i.test(navigator.language || '') ? 'zh' : 'en';
}

let current: Lang = initial();
const listeners = new Set<() => void>();

export function setLang(next: Lang) {
  if (next === current) return;
  current = next;
  try { localStorage.setItem(STORE_KEY, next); } catch {}
  document.documentElement.lang = next === 'zh' ? 'zh-CN' : 'en';
  listeners.forEach(fn => fn());
}

window.addEventListener('message', e => {
  const d = e.data;
  if (d && d.catbox === 'lang') { const l = norm(d.lang); if (l) setLang(l); }
  // 外壳全屏铺进屏幕挖孔区时发 { catbox: 'safe', top, right, bottom, left, exit }（像素，不全屏时全是 0；exit 是右上角退出钮占的宽）：写成 --safe-*，样式照着让开
  if (d && d.catbox === 'safe') for (const k of ['top', 'right', 'bottom', 'left', 'exit']) document.documentElement.style.setProperty(`--safe-${k}`, `${Number(d[k]) || 0}px`);
});
document.documentElement.lang = current === 'zh' ? 'zh-CN' : 'en';

export const getLang = () => current;

export function t(key: Key, vars?: Record<string, string | number>): string {
  let s = DICT[current][key] ?? zh[key];
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}

const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

// 组件里调用一次，语言切换时整页重渲染
export function useLang(): Lang {
  return useSyncExternalStore(subscribe, getLang);
}
