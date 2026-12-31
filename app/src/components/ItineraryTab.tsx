import { resolveBookingSpan } from '../booking-dates';
import { getLang, t, type Key } from '../i18n';
import { useEffect, useRef, useState } from 'react';
import { Play, Pause, Compass, X, Navigation, Phone, ExternalLink, MapPin, Ticket } from 'lucide-react';
import type { BookingItem, Kind, Mode, PassAttachment, Place, RouteTable, Segment, TripDay, WeatherData } from '../types';
import { WeatherBar, WeatherMini } from './Weather';
import { PassModal, PassThumb } from './QrPassModal';
import { AddressLink, Linked } from './Linked';
import { fitMap, labelSides, sideOffset } from '../map-fit.js';
import { unlessLink } from '../press';

const LEAFLET = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet';
const weekdays = () => [0, 1, 2, 3, 4, 5, 6].map(i => t(`wd.${i}` as Key));
export const modeLabel = (m: Mode) => t(`mode.${m}` as Key);
export const kindName = (k: Kind) => t(`kind.${k}` as Key);
const kindOrder: Kind[] = ['act', 'travel', 'buffer', 'free'];
const mapsTravelModes: Partial<Record<Mode, string>> = { drive: 'driving', walk: 'walking', subway: 'transit' };

function mapsDirections(place: Place, mode?: Mode) {
  const params = new URLSearchParams({
    api: '1',
    destination: place.address?.trim() || place.pos.join(','),
    dir_action: 'navigate',
  });
  const travelMode = mode && mapsTravelModes[mode];
  if (travelMode) params.set('travelmode', travelMode);
  return `https://www.google.com/maps/dir/?${params}`;
}

const toMinutes = (clock: string) => { const [h, m] = clock.split(':').map(Number); return h * 60 + m; };
const formatClock = (total: number) => {
  const rounded = Math.round(total);
  const nextDay = rounded >= 1440;
  const norm = ((rounded % 1440) + 1440) % 1440;
  const hhmm = `${String(Math.floor(norm / 60)).padStart(2, '0')}:${String(norm % 60).padStart(2, '0')}`;
  return nextDay ? t('time.nextDay', { t: hhmm }) : hhmm;
};
const formatClockWithShift = (day: TripDay, minute: number) => {
  const base = formatClock(minute);
  if (!day.tzShift || minute < day.tzShift.fromMinute) return base;
  const shifted = `${day.tzShift.label} ${formatClock(minute + day.tzShift.offsetHours * 60)}`;
  return getLang() === 'zh' ? `${base}（${shifted}）` : `${base} (${shifted})`;
};
export const segLength = (segment: Segment) => toMinutes(segment.end) - toMinutes(segment.start);
const dayBounds = (day: TripDay) => {
  const start = toMinutes(day.segments[0].start);
  const end = toMinutes(day.segments[day.segments.length - 1].end);
  return { start, end, span: Math.max(1, end - start) };
};

function findSegmentAt(segments: Segment[], minute: number) {
  const firstStart = toMinutes(segments[0].start);
  const lastEnd = toMinutes(segments[segments.length - 1].end);
  const clamped = Math.max(firstStart, Math.min(lastEnd, minute));
  const hit = segments.findIndex(seg => toMinutes(seg.start) <= clamped && clamped < toMinutes(seg.end));
  return hit >= 0 ? hit : Math.max(0, segments.length - 1);
}

export function formatMinutes(total: number) {
  if (total < 60) return t('time.min', { n: total });
  const rest = total % 60;
  return rest ? t('time.hourMin', { h: Math.floor(total / 60), m: rest }) : t('time.hour', { h: total / 60 });
}

function buildTicks(start: number, end: number) {
  const span = Math.max(1, end - start);
  const edgeGap = Math.max(120, Math.round(span * 0.17));
  const ticks: { minute: number; label: string; edge?: boolean }[] = [
    { minute: start, label: formatClock(start), edge: true },
  ];
  const step = span > 660 ? 240 : span > 420 ? 180 : 120;
  let cur = Math.ceil(start / step) * step;
  while (cur < end) {
    if (cur - start >= edgeGap && end - cur >= edgeGap) {
      ticks.push({ minute: cur, label: `${Math.floor(cur / 60)}:00` });
    }
    cur += step;
  }
  ticks.push({ minute: end, label: formatClock(end), edge: true });
  return ticks;
}

function greatCirclePath(from: readonly [number, number], to: readonly [number, number], steps = 48): [number, number][] {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const toDeg = (r: number) => (r * 180) / Math.PI;
  const lat1 = toRad(from[0]), lng1 = toRad(from[1]);
  const lat2 = toRad(to[0]), lng2 = toRad(to[1]);
  const v1 = [Math.cos(lat1) * Math.cos(lng1), Math.cos(lat1) * Math.sin(lng1), Math.sin(lat1)];
  const v2 = [Math.cos(lat2) * Math.cos(lng2), Math.cos(lat2) * Math.sin(lng2), Math.sin(lat2)];
  const dot = Math.max(-1, Math.min(1, v1[0] * v2[0] + v1[1] * v2[1] + v1[2] * v2[2]));
  const omega = Math.acos(dot);
  if (omega < 1e-6) return [[from[0], from[1]], [to[0], to[1]]];
  const sinOmega = Math.sin(omega);
  const pts: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = Math.sin((1 - t) * omega) / sinOmega;
    const b = Math.sin(t * omega) / sinOmega;
    const x = a * v1[0] + b * v2[0];
    const y = a * v1[1] + b * v2[1];
    const z = a * v1[2] + b * v2[2];
    pts.push([toDeg(Math.atan2(z, Math.hypot(x, y))), toDeg(Math.atan2(y, x))]);
  }
  return pts;
}

function headingBetween(a: [number, number], b: [number, number]) {
  const cosLat = Math.cos((((a[0] + b[0]) / 2) * Math.PI) / 180);
  const dx = (b[1] - a[1]) * cosLat;
  const dy = b[0] - a[0];
  return (Math.atan2(dx, dy) * 180) / Math.PI;
}

function interpolatePath(path: [number, number][], rawProgress: number) {
  if (path.length === 0) return null;
  const t = Math.max(0, Math.min(1, rawProgress));
  if (path.length === 1) return { pos: path[0], bearing: 0, traveled: [path[0]] as [number, number][] };

  const cum: number[] = [0];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i];
    const cosLat = Math.cos((((a[0] + b[0]) / 2) * Math.PI) / 180);
    cum.push(cum[i - 1] + Math.hypot((b[1] - a[1]) * cosLat, b[0] - a[0]));
  }
  const total = cum[cum.length - 1];
  if (total < 1e-9) return { pos: path[0], bearing: 0, traveled: [path[0]] as [number, number][] };

  const target = t * total;
  let idx = 1;
  while (idx < cum.length - 1 && cum[idx] < target) idx++;
  const segLen = cum[idx] - cum[idx - 1];
  const localT = segLen > 1e-9 ? (target - cum[idx - 1]) / segLen : 0;
  const a = path[idx - 1], b = path[idx];
  const pos: [number, number] = [a[0] + (b[0] - a[0]) * localT, a[1] + (b[1] - a[1]) * localT];
  return { pos, bearing: headingBetween(a, b), traveled: [...path.slice(0, idx), pos] as [number, number][] };
}

function personIconHtml(moving: boolean, mode: Mode | undefined, bearing: number) {
  if (moving) {
    const isFlight = mode === 'flight';
    return `<div class="person-arrow${isFlight ? ' flight' : ''}" style="transform:rotate(${bearing.toFixed(1)}deg)">
      <span class="person-pulse"></span>
      <svg viewBox="0 0 32 32" width="${isFlight ? 32 : 26}" height="${isFlight ? 32 : 26}" aria-hidden="true">
        <path d="M16 2.5 L27.5 26.5 L16 21 L4.5 26.5 Z" fill="#e0457b" stroke="#ffffff" stroke-width="2.6" stroke-linejoin="round"/>
      </svg>
    </div>`;
  }
  return `<div class="person-here">
    <span class="person-here-arrow" aria-hidden="true">
      <svg viewBox="0 0 28 28" width="22" height="22">
        <path d="M14 25 L4 11 H10 V3 H18 V11 H24 Z" fill="#e0457b" stroke="#ffffff" stroke-width="2.2" stroke-linejoin="round"/>
      </svg>
    </span>
    <span class="person-here-dot"></span>
  </div>`;
}

/**
 * 双指捏合缩放：
 * - 手机触屏：Leaflet 自带 touchZoom；
 * - Mac 触控板捏合（Chrome / Electron 会发 ctrlKey + wheel）：只在按住 ctrl（即捏合）时缩放地图，普通两指滑动仍然滚动页面；
 * - Safari 触控板捏合：走 gesturestart / gesturechange。
 */
function patchPinchZoom(L: any) {
  const proto = L?.Map?.ScrollWheelZoom?.prototype;
  if (!proto || proto.__catboxPinchOnly) return;
  const original = proto._onWheelScroll;
  proto._onWheelScroll = function (this: any, e: WheelEvent) {
    if (!e.ctrlKey) return;
    original.call(this, e);
  };
  proto.__catboxPinchOnly = true;
}

function bindSafariGesture(map: any, el: HTMLElement) {
  let startZoom = 0;
  let origin: any = null;
  const onStart = (e: any) => {
    e.preventDefault();
    startZoom = map.getZoom();
    const rect = el.getBoundingClientRect();
    origin = map.containerPointToLatLng([e.clientX - rect.left, e.clientY - rect.top]);
  };
  const onChange = (e: any) => {
    e.preventDefault();
    if (!e.scale) return;
    const next = Math.max(map.getMinZoom(), Math.min(map.getMaxZoom(), startZoom + Math.log2(e.scale)));
    map.setZoomAround(origin || map.getCenter(), next, { animate: false });
  };
  const onEnd = (e: any) => e.preventDefault();
  el.addEventListener('gesturestart', onStart);
  el.addEventListener('gesturechange', onChange);
  el.addEventListener('gestureend', onEnd);
  return () => {
    el.removeEventListener('gesturestart', onStart);
    el.removeEventListener('gesturechange', onChange);
    el.removeEventListener('gestureend', onEnd);
  };
}

/** 地图上地点标签有多宽（字体照 styles.css 的 .map-label，含左右内边距和描边） */
let ruler: CanvasRenderingContext2D | null = null;
function labelWidth(el: HTMLElement, text: string, max: number) {
  ruler ||= document.createElement('canvas').getContext('2d');
  if (!ruler) return max;
  ruler.font = `700 ${0.73 * parseFloat(getComputedStyle(document.documentElement).fontSize)}px ${getComputedStyle(el.parentElement || el).fontFamily}`;
  return Math.min(max, Math.ceil(ruler.measureText(text).width) + 15);
}

/** 地图库把字符串标签当 HTML：行程里的文字一律包成文本节点再给它 */
const plain = (text: string) => document.createTextNode(text);

function loadLeaflet(): Promise<any> {
  const w = window as any;
  if (!w.__leafletLoading) {
    // 样式也等到：没有它标签量不准宽度，会飘离标记。样式取不到不算失败
    const css = new Promise<void>(resolve => {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = `${LEAFLET}.css`;
      link.onload = link.onerror = () => resolve();
      document.head.appendChild(link);
    });
    const js = new Promise<void>((resolve, reject) => {
      if (w.L) { resolve(); return; }
      const script = document.createElement('script');
      script.src = `${LEAFLET}.js`;
      script.onload = () => {
        if (w.L) resolve();
        else { script.remove(); reject(new Error('Leaflet failed to initialize')); }
      };
      script.onerror = err => { script.remove(); reject(err); };
      document.head.appendChild(script);
    });
    w.__leafletLoading = Promise.all([js, css]).then(() => w.L);
    w.__leafletLoading.catch(() => { delete w.__leafletLoading; });   // 下次再试
  }
  return w.__leafletLoading;
}

export function ItineraryTab({
  index,
  onDay,
  days,
  places,
  routes,
  calendarDates,
  bookings = [],
  weather = null,
}: {
  index: number;
  onDay: (next: number) => void;
  days: TripDay[];
  places: Record<string, Place>;
  routes: RouteTable;
  calendarDates: string[];
  bookings?: BookingItem[];
  weather?: WeatherData | null;
}) {
  const [picked, setPicked] = useState<number | null>(null);
  const [minute, setMinute] = useState<number>(() => toMinutes((days[index] || days[0]).segments[0].start));
  const [mapWidth, setMapWidth] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [mapState, setMapState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [placeKey, setPlaceKey] = useState<string | null>(null);
  const [activePass, setActivePass] = useState<{ booking: BookingItem; passes: PassAttachment[]; start: number } | null>(null);
  const placeCard = useRef<HTMLElement>(null);

  const holder = useRef<HTMLDivElement>(null);
  const map = useRef<any>(null);
  const layer = useRef<any>(null);
  const personLayer = useRef<any>(null);
  const personMarker = useRef<any>(null);
  const personIconKey = useRef<string>('');
  const trailLine = useRef<any>(null);
  const lastCameraKey = useRef<string>('');

  const day = days[index] || days[0];
  const { start: dayStart, end: dayEnd, span: daySpan } = dayBounds(day);
  const clampedMinute = Math.max(dayStart, Math.min(dayEnd, minute));
  const sliderFrac = (clampedMinute - dayStart) / daySpan;
  const ticks = buildTicks(dayStart, dayEnd);
  const chosen = picked === null ? undefined : day.segments[picked];
  const activeSeg = day.segments[findSegmentAt(day.segments, clampedMinute)];
  const totals = kindOrder.map(kind => [kind, day.segments.filter(i => i.kind === kind).reduce((s, i) => s + segLength(i), 0)] as const);

  const segmentPath = (segment: Segment): [number, number][] => {
    if (segment.leg) {
      const from = places[segment.leg.from];
      const to = places[segment.leg.to];
      if (!from || !to) return [];
      if (segment.leg.mode === 'flight') return greatCirclePath(from.pos, to.pos, 48);
      const route = routes[segment.leg.route || `${segment.leg.from}-${segment.leg.to}`];
      return route?.path ?? [[...from.pos], [...to.pos]];
    }
    const p = segment.place ? places[segment.place] : undefined;
    return p ? [[...p.pos]] : [];
  };

  const dayDates = days.map(d => d.date);
  const currentDay = dayDates.indexOf(day.date);
  const dayBookings = bookings.filter(booking => {
    const span = resolveBookingSpan(booking, dayDates);
    return span && span[0] <= currentDay && currentDay <= span[1];
  });

  const assignedBookingIds = new Set(day.segments.map(segment => segment.bookingId));

  const bookingCoversDay = (b: BookingItem, date: string) => {
    const s = b.startDate ? dayDates.indexOf(b.startDate) : -1;
    const e = b.endDate ? dayDates.indexOf(b.endDate) : s;
    const d = dayDates.indexOf(date);
    return s >= 0 && d >= s && d <= (e >= s ? e : s);
  };

  const openPlace = (key: string) => {
    setPlaceKey(key);
    window.setTimeout(() => placeCard.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 60);
  };

  const place = placeKey ? places[placeKey] : undefined;
  const placeSegments = placeKey
    ? day.segments.map((seg, order) => ({ seg, order })).filter(({ seg }) => seg.place === placeKey || seg.leg?.from === placeKey || seg.leg?.to === placeKey)
    : [];
  const placeBookings = placeKey
    ? bookings
        .filter(b => b.places?.includes(placeKey))
        .map(b => ({ b, today: bookingCoversDay(b, day.date) }))
        .sort((x, y) => Number(y.today) - Number(x.today) || dayDates.indexOf(x.b.startDate || '') - dayDates.indexOf(y.b.startDate || ''))
    : [];
  const placeOption = placeKey ? day.options?.find(o => o.place === placeKey) : undefined;

  const choose = (next: number) => {
    setPlaying(false);
    onDay(next);
    setPicked(null);
    setPlaceKey(null);
    setMinute(toMinutes(days[next].segments[0].start));
  };

  const pick = (order: number) => {
    setPlaying(false);
    setPicked(current => {
      if (current === order) return null;
      const seg = day.segments[order];
      if (seg) setMinute(Math.round((toMinutes(seg.start) + toMinutes(seg.end)) / 2));
      return order;
    });
  };

  const scrub = (nextMinute: number) => {
    setPlaying(false);
    const clamped = Math.max(dayStart, Math.min(dayEnd, nextMinute));
    setMinute(clamped);
    setPicked(findSegmentAt(day.segments, clamped));
  };

  const togglePlay = () => {
    setPlaying(current => {
      if (!current) {
        const startAt = clampedMinute >= dayEnd - 5 ? dayStart : clampedMinute;
        setMinute(startAt);
        setPicked(findSegmentAt(day.segments, startAt));
      }
      return !current;
    });
  };

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      setMinute(current => {
        const seg = day.segments[findSegmentAt(day.segments, current)];
        const step = seg?.leg?.mode === 'flight' ? 4 : seg?.leg ? 1.5 : 6;
        const next = Math.min(dayEnd, Math.round(current + step));
        setPicked(findSegmentAt(day.segments, next));
        if (next >= dayEnd) setPlaying(false);
        return next;
      });
    }, 65);
    return () => window.clearInterval(timer);
  }, [playing, day, dayEnd]);

  useEffect(() => {
    let cancelled = false;
    let unbindGesture: (() => void) | null = null;
    // 换了一组地点会拆掉旧地图重建：先回到「加载中」，新地图建好再切「就绪」，标记和人物才会重画
    setMapState('loading');
    loadLeaflet().then(L => {
      if (cancelled || !holder.current || map.current) return;
      const firstPlace = Object.values(places)[0]?.pos || [43.6, -79.4];
      patchPinchZoom(L);
      map.current = L.map(holder.current, {
        scrollWheelZoom: true, // 已改为只响应捏合（ctrl+wheel），普通滚动仍滚页面
        wheelPxPerZoomLevel: 40,
        wheelDebounceTime: 20,
        touchZoom: true,
        bounceAtZoomLimits: false,
        minZoom: 2,
        maxZoom: 18,
        zoomSnap: 0.25,
        worldCopyJump: true,
      }).setView(firstPlace, 8);
      unbindGesture = bindSafariGesture(map.current, holder.current);
      // OpenStreetMap 官方底图要求请求带来源（Referer）；双击打开的 file:// 页面不带，会被拦成「Access blocked」，改用德国社区底图
      const tiles = location.protocol === 'file:'
        ? { url: 'https://tile.openstreetmap.de/{z}/{x}/{y}.png', attribution: '© OpenStreetMap contributors · openstreetmap.de' }
        : { url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', attribution: '© OpenStreetMap' };
      L.tileLayer(tiles.url, { maxZoom: 18, attribution: tiles.attribution }).addTo(map.current);
      layer.current = L.layerGroup().addTo(map.current);
      personLayer.current = L.layerGroup().addTo(map.current);
      setMapWidth(holder.current.clientWidth);
      map.current.on('resize', () => setMapWidth(holder.current?.clientWidth || 0));
      setMapState('ready');
    }).catch(() => setMapState('failed'));
    return () => {
      cancelled = true;
      unbindGesture?.();
      personMarker.current = null;
      personIconKey.current = '';
      trailLine.current = null;
      map.current?.remove();
      map.current = null;
    };
  }, [places]);

  useEffect(() => {
    const L = (window as any).L;
    if (mapState !== 'ready' || !L || !map.current) return;
    layer.current.clearLayers();
    const all: [number, number][] = [];
    const seen: string[] = [];
    const note = (p?: string) => { if (p && places[p] && !seen.includes(p)) seen.push(p); };
    const isFlightActive = chosen?.leg?.mode === 'flight';

    day.segments.forEach((segment, order) => {
      note(segment.leg?.from ?? segment.place);
      note(segment.leg?.to);
      if (!segment.leg) return;
      const path = segmentPath(segment);
      if (!path.length) return;
      const active = picked === order;
      const isFlight = segment.leg.mode === 'flight';
      L.polyline(path, {
        color: active ? '#e0457b' : '#7a4fc4',
        weight: isFlight ? (active ? 4.5 : 3) : (active ? 6 : 4.5),
        opacity: picked === null || active ? (isFlight ? 0.7 : 0.85) : 0.3,
        dashArray: isFlight ? '8 8' : (segment.leg.mode === 'walk' || segment.leg.mode === 'subway' ? '4 8' : undefined),
      }).bindTooltip(plain(`${segment.label} · ${modeLabel(segment.leg.mode)}`), { sticky: true })
        .on('click', () => { setPlaying(false); setPicked(order); setMinute(Math.round((toMinutes(segment.start) + toMinutes(segment.end)) / 2)); })
        .addTo(layer.current);
      all.push(...path);
    });

    const optionKeys = (day.options ?? []).map(o => o.place).filter(k => places[k] && !seen.includes(k));
    const labelled = (isFlightActive ? seen.filter(k => k === chosen?.leg?.from || k === chosen?.leg?.to) : seen);
    const labelKeys = [...labelled, ...optionKeys];
    const labelText = (key: string) => (optionKeys.includes(key) ? t('map.opt', { name: places[key].name }) : places[key].name);
    const labelMax = Math.min(190, Math.round(mapWidth * 0.45));
    holder.current?.style.setProperty('--label-max', `${labelMax}px`);

    // 先定镜头，再照这个镜头决定标签朝哪边，最后画标记
    for (const key of labelKeys) all.push([...places[key].pos]);
    let cameraKey = `${day.date}:all`;
    let bounds = all;
    let maxZoom = day.segments.some(seg => seg.leg?.mode === 'flight') ? 4 : 15;

    if (picked !== null && chosen) {
      if (isFlightActive) {
        cameraKey = `${day.date}:flight:${picked}`;
        bounds = segmentPath(chosen);
        maxZoom = 3;
      } else {
        let from = picked, to = picked;
        if (!chosen.leg) {
          while (from > 0 && day.segments[from - 1]?.leg?.mode !== 'flight') { from--; if (day.segments[from]?.leg) break; }
          while (to < day.segments.length - 1 && day.segments[to + 1]?.leg?.mode !== 'flight') { to++; if (day.segments[to]?.leg) break; }
        }
        const localSlice = day.segments.slice(Math.max(0, from), to + 1).filter(s => s.leg?.mode !== 'flight').flatMap(segmentPath);
        cameraKey = `${day.date}:local:${from}-${to}`;
        bounds = localSlice.length ? localSlice : segmentPath(chosen);
        maxZoom = 15;
      }
    }

    const sideOf: Record<string, keyof typeof sideOffset> = {};
    const size = { w: mapWidth, h: holder.current?.clientHeight || 0 };
    if (bounds.length && size.w && size.h) {
      const flat = (pos: readonly [number, number]) => { const p = map.current.project([...pos], 0); return { x: p.x, y: p.y }; };
      const labels = labelKeys.map(key => ({ ...flat(places[key].pos), w: labelWidth(holder.current!, labelText(key), labelMax) }));
      // 角上的缩放按钮、提示和底图署名：标签不压它们
      const avoid = [{ l: 0, r: 52, t: 0, b: 80 }, { l: size.w - 230, r: size.w, t: 0, b: 32 }, { l: size.w - 160, r: size.w, t: size.h - 20, b: size.h }];
      const inside = new Set(bounds.map(p => p.join()));
      const single = bounds.every(pt => pt[0] === bounds[0][0] && pt[1] === bounds[0][1]);
      let zoom: number, center: { x: number; y: number }, sides: string[];
      if (single) {
        zoom = picked !== null ? 15 : 11;
        center = flat(bounds[0]);
        sides = labelSides(labels.map(p => ({ x: (p.x - center.x) * 2 ** zoom + size.w / 2, y: (p.y - center.y) * 2 ** zoom + size.h / 2, w: p.w })), size, avoid);
      } else {
        // 留白只照顾镜头里要看的那几个标签，镜头外的不算
        const shown = labelKeys.map((key, i) => ({ key, ...labels[i] })).filter(p => inside.has(places[p.key].pos.join()));
        const fit = fitMap({ world: bounds.map(flat), labels: shown, size, maxZoom, avoid })!;
        ({ zoom, center } = fit);
        sides = labelSides(labels.map(p => ({ x: (p.x - center.x) * 2 ** zoom + size.w / 2, y: (p.y - center.y) * 2 ** zoom + size.h / 2, w: p.w })), size, avoid);
        shown.forEach((p, i) => { sides[labelKeys.indexOf(p.key)] = fit.sides[i]; });
      }
      labelKeys.forEach((key, i) => { sideOf[key] = sides[i] as keyof typeof sideOffset; });

      const at = `${cameraKey}@${size.w}`;
      if (at !== lastCameraKey.current) {
        const last = lastCameraKey.current;
        const animate = last.startsWith(`${day.date}:`) && last.endsWith(`@${size.w}`);
        lastCameraKey.current = at;
        const target = map.current.unproject([center.x, center.y], 0);
        if (animate) map.current.flyTo(target, zoom, { duration: 0.75 });
        else map.current.setView(target, zoom, { animate: false });
      }
    }

    const focus = chosen ? [chosen.leg?.from ?? chosen.place, chosen.leg?.to] : [];
    const flightEndpoints = isFlightActive && chosen?.leg ? [chosen.leg.from, chosen.leg.to] : [];
    seen.forEach((key, order) => {
      const place = places[key];
      const icon = L.divIcon({
        className: '', iconSize: [28, 28], iconAnchor: [14, 14],
        html: `<span class="map-pin${focus.includes(key) ? ' on' : ''}">${order + 1}</span>`,
      });
      const marker = L.marker(place.pos, { icon, zIndexOffset: focus.includes(key) ? 500 : 0, title: t('place.openTitle', { name: place.name }) });
      if (!isFlightActive || flightEndpoints.includes(key)) {
        marker.bindTooltip(plain(place.name), {
          permanent: true,
          interactive: true,
          direction: sideOf[key] || 'right',
          offset: sideOffset[sideOf[key] || 'right'],
          className: 'map-label',
        });
      }
      marker.on('click', () => openPlace(key));
      marker.addTo(layer.current);
    });

    (day.options ?? []).forEach(option => {
      const place = places[option.place];
      if (!place || seen.includes(option.place)) return;
      const icon = L.divIcon({ className: '', iconSize: [28, 28], iconAnchor: [14, 14], html: `<span class="map-pin opt">${t('map.optPin')}</span>` });
      L.marker(place.pos, { icon }).bindTooltip(plain(t('map.opt', { name: place.name })), { permanent: true, interactive: true, direction: sideOf[option.place] || 'right', offset: sideOffset[sideOf[option.place] || 'right'], className: 'map-label opt' })
        .on('click', () => { setPlaying(false); setPicked(null); map.current.setView(place.pos, 13); openPlace(option.place); }).addTo(layer.current);
    });
  }, [day, picked, mapState, places, routes, mapWidth]);

  useEffect(() => {
    const L = (window as any).L;
    if (mapState !== 'ready' || !L || !personLayer.current) return;
    const seg = day.segments[findSegmentAt(day.segments, clampedMinute)];
    if (!seg) return;
    let moving = false, mode: Mode | undefined, pos: [number, number] | null = null, bearing = 0, traveled: [number, number][] = [];
    if (seg.leg) {
      const s = toMinutes(seg.start), e = toMinutes(seg.end);
      const prog = e > s ? Math.max(0, Math.min(1, (clampedMinute - s) / (e - s))) : 0;
      const interp = interpolatePath(segmentPath(seg), prog);
      if (interp) { moving = true; mode = seg.leg.mode; pos = interp.pos; bearing = interp.bearing; traveled = interp.traveled; }
    } else if (seg.place && places[seg.place]) {
      pos = [...places[seg.place].pos];
    }
    if (!pos) {
      personLayer.current.clearLayers();
      personMarker.current = null;
      personIconKey.current = '';
      trailLine.current = null;
      return;
    }

    if (!trailLine.current) {
      trailLine.current = L.polyline(traveled, { color: '#e0457b', weight: mode === 'flight' ? 4.5 : 5.5, opacity: 0.95, interactive: false }).addTo(personLayer.current);
    } else {
      trailLine.current.setLatLngs(moving ? traveled : []);
      trailLine.current.setStyle({ weight: mode === 'flight' ? 4.5 : 5.5 });
    }

    const nextIconKey = moving ? (mode === 'flight' ? 'flight' : 'move') : 'stay';
    if (!personMarker.current || personIconKey.current !== nextIconKey) {
      const icon = L.divIcon({
        className: 'person-marker-wrap',
        iconSize: moving ? [38, 38] : [34, 42],
        iconAnchor: moving ? [19, 19] : [17, 38],
        html: personIconHtml(moving, mode, bearing),
      });
      personIconKey.current = nextIconKey;
      if (!personMarker.current) {
        personMarker.current = L.marker(pos, { icon, zIndexOffset: 1000, interactive: false }).addTo(personLayer.current);
      } else {
        personMarker.current.setLatLng(pos);
        personMarker.current.setIcon(icon);
      }
    } else {
      personMarker.current.setLatLng(pos);
      if (moving) {
        const arrow = personMarker.current.getElement()?.querySelector('.person-arrow') as HTMLElement | null;
        if (arrow) arrow.style.transform = `rotate(${bearing.toFixed(1)}deg)`;
      }
    }
  }, [day, clampedMinute, mapState, places, routes]);

  return (
    <div className="tab-stack">
      {/* 1. 竖版优先：上面是紧凑日历，紧接着下面是当天 Title */}
      <section className="section-block cal-section">
        <div className="mini-cal" role="group" aria-label={t('cal.aria')}>
          {weekdays().map((w, i) => <span className="mini-head" key={i}>{w}</span>)}
          {calendarDates.map(date => {
            const first = days.findIndex(d => d.date === date);
            const item = first >= 0 ? days[first] : undefined;
            const num = date.startsWith('01/') ? `1/${Number(date.slice(3))}` : String(Number(date.slice(3)));
            if (!item) return <span className="mini-off" key={date}>{num}</span>;
            const isActive = item.date === day.date;
            return (
              <button
                type="button"
                key={date}
                aria-pressed={isActive}
                className={`cal-btn${isActive ? ' active' : ''}${item.theme ? ` theme-${item.theme}` : ''}`}
                onClick={() => choose(first)}
              >
                <span className="cal-num">{num}</span>
                {item.shortTag && <span className="cal-tag">{item.shortTag}</span>}
                <WeatherMini w={weather?.days[item.date]} />
              </button>
            );
          })}
        </div>

        <div className="day-title-bar">
          <div className="day-title-meta">
            <span className="day-date-label">{day.date} · {day.weekday}</span>
            <span className="day-clock">{day.clock}</span>
          </div>
          <h2 className="day-title-main">{day.title}</h2>
          <WeatherBar w={weather?.days[day.date]} updatedAt={weather?.updatedAt} />
          <div className="day-bounds">
            <span className="day-bound start">{day.departLabel}</span>
            <span className="day-bound end">{day.returnLabel}</span>
          </div>
        </div>
      </section>


      {/* 2. 紧凑 24h 时间滑块 */}
      <section className="section-block slider-section">
        <div className="day-slider-wrap">
          <div
            className={`day-slider-pill${chosen ? ` ${chosen.kind}` : ' idle'}`}
            style={{ left: `${sliderFrac * 100}%`, transform: `translateX(${-sliderFrac * 100}%)` }}
            aria-hidden="true"
          >
            <b>{formatClockWithShift(day, clampedMinute)}</b>
            {activeSeg && <span>{activeSeg.label}</span>}
          </div>
          <div className="day-slider-stage">
            <div className="day-slider-track" aria-hidden="true">
              {day.segments.map((segment, order) => (
                <span
                  key={order}
                  className={`slider-seg ${segment.kind}${picked === order ? ' on' : ''}`}
                  style={{
                    left: `${((toMinutes(segment.start) - dayStart) / daySpan) * 100}%`,
                    width: `${(segLength(segment) / daySpan) * 100}%`,
                  }}
                />
              ))}
            </div>
            <input
              type="range"
              className={`day-slider-input${chosen ? ` ${chosen.kind}` : ''}`}
              min={dayStart}
              max={dayEnd}
              step={1}
              value={clampedMinute}
              aria-label={t('slider.aria')}
              onChange={e => scrub(Number(e.target.value))}
              onPointerDown={() => { setPlaying(false); if (picked === null) setPicked(findSegmentAt(day.segments, clampedMinute)); }}
            />
          </div>
        </div>

        <div className="day-hours" aria-hidden="true">
          {ticks.map(t => (
            <span key={t.minute} className={t.edge ? 'edge' : undefined} style={{ left: `${((t.minute - dayStart) / daySpan) * 100}%` }}>
              {t.label}
            </span>
          ))}
        </div>

        <div className="slider-foot">
          <div className="day-legend">
            {totals.filter(([, total]) => total > 0).map(([kind, total]) => (
              <span key={kind}><i className={`bar-dot ${kind}`} />{kindName(kind)} <b>{formatMinutes(total)}</b></span>
            ))}
          </div>
          <div className="slider-controls">
            <button type="button" className="chip-btn" onClick={togglePlay}>
              {playing ? <><Pause size={13} /> {t('play.pause')}</> : <><Play size={13} /> {t('play.play')}</>}
            </button>
            {picked !== null && (
              <button type="button" className="chip-btn" onClick={() => { setPlaying(false); setPicked(null); }}>
                <Compass size={13} /> {t('play.all')}
              </button>
            )}
          </div>
        </div>
      </section>

      {/* 3. 互动路线地图 */}
      <div className="map-stage">
        <div className="map-canvas" ref={holder} role="application" aria-label={t('map.aria', { date: day.date })} />
        {mapState === 'loading' && <div className="cb-loading cb-cover map-loading" />}
        {mapState === 'failed' && <p className="map-fallback">{t('map.failed')}</p>}
        {mapState === 'ready' && !place && <span className="map-hint">{t('map.hint')}</span>}
      </div>

      {/* 地点详情卡：点地图上的地点弹出；有订票的直接显示二维码 */}
      {place && placeKey && (
        <section className="place-card" ref={placeCard} aria-label={t('place.aria', { name: place.name })}>
          <div className="place-head">
            <MapPin size={17} className="place-ico" />
            <div className="place-title">
              <h3 translate="no">{place.name}</h3>
              <span className="place-addr"><AddressLink place={place} fallback={t('place.openMap')} /></span>
            </div>
            <button type="button" className="icon-btn" onClick={() => setPlaceKey(null)} aria-label={t('place.close')}>
              <X size={17} />
            </button>
          </div>

          <div className="place-links">
            <a
              className="place-link"
              href={mapsDirections(place)}
              target="_blank"
              rel="noreferrer"
            >
              <Navigation size={13} /> {t('place.nav')}
            </a>
            {place.phone && (
              <a className="place-link" href={`tel:${place.phone.replace(/[^+\d]/g, '')}`} target="_top">
                <Phone size={13} /> <span translate="no">{place.phone}</span>
              </a>
            )}
            <button type="button" className="place-link" onClick={() => map.current?.flyTo(place.pos, 15, { duration: 0.6 })}>
              <MapPin size={13} /> {t('place.zoom')}
            </button>
          </div>

          {place.note && <p className="place-note"><Linked text={place.note} /></p>}
          {placeOption && <p className="place-note"><Linked text={t('map.opt', { name: placeOption.note })} /></p>}

          {placeSegments.length > 0 && (
            <div className="place-block">
              <div className="place-block-title">{t('place.today', { date: day.date })}</div>
              <ul className="place-segs">
                {placeSegments.map(({ seg, order }) => (
                  <li key={order} onClick={unlessLink(() => pick(order))}>
                    <button type="button" aria-label={`${seg.start}–${seg.end} ${seg.label}`}>{seg.start}–{seg.end}</button>
                    <span><Linked text={seg.label} />{seg.note ? <small><Linked text={seg.note} /></small> : null}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {placeBookings.length > 0 ? (
            <div className="place-block">
              <div className="place-block-title">{t('place.bookings')}</div>
              {placeBookings.map(({ b, today }) => {
                const passes = b.passes ?? [];
                return (
                  <article key={b.id} className={`place-booking status-${b.status}${today ? ' is-today' : ''}`}>
                    <div className="pb-top">
                      <span className={`status-badge status-${b.status}`}>{b.statusLabel}</span>
                      <span className="pb-date">{b.date}{b.time ? ` · ${b.time}` : ''}</span>
                    </div>
                    <div className="pb-title">
                      {b.url ? (
                        <a href={b.url} target="_blank" rel="noreferrer" translate="no">{b.title} <ExternalLink size={11} /></a>
                      ) : <span translate="no">{b.title}</span>}
                    </div>
                    {b.subtitle && <div className="pb-sub"><Linked text={b.subtitle} /></div>}
                    {(b.confirmation || b.price || b.cancelDeadline) && (
                      <dl className="pb-facts">
                        {b.confirmation && <><dt>{t('place.conf')}</dt><dd translate="no">{b.confirmation}</dd></>}
                        {b.price && <><dt>{t('place.price')}</dt><dd>{b.price}</dd></>}
                        {b.cancelDeadline && <><dt>{t('place.cancel')}</dt><dd><Linked text={b.cancelDeadline} /></dd></>}
                      </dl>
                    )}
                    {passes.length > 0 && (
                      <div className="pb-passes">
                        <div className="pb-passes-title">
                          {t(passes.every(p => p.kind === 'qr') ? 'place.qrCount' : 'place.passCount', { n: passes.length })}
                        </div>
                        <div className="pb-pass-grid">
                          {passes.map((p, i) => (
                            <PassThumb key={i} pass={p} onOpen={() => setActivePass({ booking: b, passes, start: i })} />
                          ))}
                        </div>
                      </div>
                    )}
                    <p className="pb-notes"><Linked text={b.notes} /></p>
                  </article>
                );
              })}
            </div>
          ) : (
            placeSegments.length === 0 && !place.note && <p className="place-note muted">{t('place.empty')}</p>
          )}
        </section>
      )}

      {activePass && (
        <PassModal booking={activePass.booking} passes={activePass.passes} startIndex={activePass.start} onClose={() => setActivePass(null)} />
      )}

      {/* 当天备选（若有） */}
      {day.options && day.options.length > 0 && (
        <ul className="day-options" aria-label={t('day.optionsAria')}>
          {day.options.map(option => {
            const p = places[option.place];
            if (!p) return null;
            return (
              <li key={option.place} onClick={unlessLink(() => { setPlaying(false); setPicked(null); map.current?.setView(p.pos, 13); openPlace(option.place); })}>
                <button type="button" className="map-pin opt" aria-label={t('place.openTitle', { name: p.name })}>{t('map.optPin')}</button>
                <span>
                  <b>{p.name}</b><Linked text={option.note} />
                  {p.address?.trim() && <span className="itinerary-address"><AddressLink place={p} fallback="" /></span>}
                </span>
              </li>
            );
          })}
        </ul>
      )}

      {/* 4. 竖版紧凑时间轴 */}
      <section className="section-block timeline-section">
        <div className="timeline-head">
          <h3>{t('day.schedule')}</h3>
        </div>
        <ol className="v-timeline">
          {day.segments.map((seg, order) => {
            const destination = seg.leg ? places[seg.leg.to] : undefined;
            const location = destination ?? (seg.place ? places[seg.place] : undefined);
            const segmentBookings = seg.bookingId
              ? bookings.filter(b => b.id === seg.bookingId)
              : dayBookings.filter(b =>
                !assignedBookingIds.has(b.id) && seg.place && b.places?.includes(seg.place)
                && (b.passes?.length || b.confirmation?.trim()));
            return (
              <li key={order} className={picked === order ? 'on' : undefined}>
                <div className="v-row" onClick={unlessLink(() => pick(order))}>
                  <button type="button" className="v-time" aria-pressed={picked === order} aria-label={`${seg.start} ${seg.label}`}>
                    <b>{seg.start}</b>
                    <small>{formatMinutes(segLength(seg))}</small>
                  </button>
                  <div className="v-rail" aria-hidden="true">
                    <span className={`v-dot ${seg.kind}`} />
                  </div>
                  <div className="v-body">
                    <div className="v-title-row">
                      <strong translate="no"><Linked text={seg.label} /></strong>
                      <span className={`v-kind ${seg.kind}`}>{seg.leg ? modeLabel(seg.leg.mode) : kindName(seg.kind)}</span>
                    </div>
                    {seg.note && <p className="desc" translate="no"><Linked text={seg.note} /></p>}
                    {location?.address?.trim() && <span className="itinerary-address"><AddressLink place={location} fallback="" /></span>}
                  </div>
                </div>
                {segmentBookings.map(booking => {
                  const passes = (booking.passes ?? []).filter(pass => !seg.passLabels || seg.passLabels.includes(pass.label));
                  const confirmation = booking.confirmation?.trim();
                  if (!passes.length && !confirmation) return null;
                  return (
                    <div key={booking.id} className="v-passes">
                      {passes.map((pass, start) => (
                        <button
                          key={start}
                          type="button"
                          className="chip-btn v-pass"
                          aria-label={t('qr.show', { label: pass.label })}
                          onClick={() => setActivePass({ booking, passes, start })}
                        >
                          <Ticket size={15} aria-hidden="true" />
                          <span translate="no">{pass.label}</span>
                        </button>
                      ))}
                      {!passes.length && <code translate="no">{confirmation}</code>}
                    </div>
                  );
                })}
                {destination && seg.leg?.mode !== 'flight' && (
                  <a
                    className="place-link v-nav"
                    href={mapsDirections(destination, seg.leg?.mode)}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={t('day.navigateTo', { name: destination.name })}
                  >
                    <Navigation size={13} aria-hidden="true" /> {t('day.googleMaps')}
                  </a>
                )}
              </li>
            );
          })}
        </ol>
        {day.tip && <p className="map-tip"><Linked text={day.tip} /></p>}
      </section>
    </div>
  );
}
