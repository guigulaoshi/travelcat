import { resolveBookingSpan } from '../booking-dates';
import { t } from '../i18n';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  ArrowRight,
  Barcode,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  QrCode,
} from 'lucide-react';
import type { BookingItem, PassAttachment, Place, TripDay } from '../types';
import { Linked, PlaceLine } from './Linked';
import { PassModal } from './QrPassModal';

type FilterKey = 'all' | 'todo' | 'booked';

interface SpanCell {
  rowSpan: number;
  items: BookingItem[];
}

type LaneMap = Map<number, SpanCell | 'covered'>;

function PassIcon({ kind }: { kind: PassAttachment['kind'] }) {
  if (kind === 'qr') return <QrCode size={13} />;
  if (kind === 'barcode') return <Barcode size={13} />;
  if (kind === 'pdf') return <FileText size={13} />;
  return <ImageIcon size={13} />;
}

function packBucketsIntoLane(
  buckets: { start: number; end: number; items: BookingItem[] }[],
): LaneMap {
  const map: LaneMap = new Map();
  const sorted = [...buckets].sort((a, b) => (a.start - b.start) || ((b.end - b.start) - (a.end - a.start)));
  for (const b of sorted) {
    b.items.sort((x, y) => (x.time || '99:99').localeCompare(y.time || '99:99'));
    let blocked = false;
    for (let r = b.start; r <= b.end; r++) {
      if (map.has(r)) { blocked = true; break; }
    }
    if (!blocked) {
      map.set(b.start, { rowSpan: b.end - b.start + 1, items: b.items });
      for (let r = b.start + 1; r <= b.end; r++) map.set(r, 'covered');
    } else {
      const slot = map.get(b.start);
      if (slot && slot !== 'covered') {
        slot.items.push(...b.items);
      } else {
        for (let r = b.start; r >= 0; r--) {
          const prev = map.get(r);
          if (prev && prev !== 'covered') { prev.items.push(...b.items); break; }
        }
      }
    }
  }
  return map;
}

/**
 * 不按「机票/租车/住宿/门票」硬切分，而是按日程自然排布：
 * - 第 1 内容列（当日预订）：放每天的单日预订（机票、餐厅、门票、单日活动，及无冲突的机动备选）
 * - 右侧跨日列（自动贪心分轨）：放跨多天的预订与连续住宿链（同轨绝不重叠，跨天自动 rowSpan 纵向合并）
 * - 排不进任何一天的（outside）：列在表下面「行程外的预订」
 */
function buildUnifiedLanes(bookings: BookingItem[], dayDates: string[]): {
  daily: LaneMap;
  spanLanes: LaneMap[];
  outside: BookingItem[];
} {
  const dailyBuckets = new Map<string, { start: number; end: number; items: BookingItem[] }>();
  const spanEntries: { start: number; end: number; item: BookingItem }[] = [];
  const outside: BookingItem[] = [];

  for (const item of bookings) {
    const span = resolveBookingSpan(item, dayDates);
    if (!span) { outside.push(item); continue; }
    const [start, end] = span;
    const isMultiDayTrack = item.category === 'stay' || item.category === 'car' || (end > start && item.status !== 'optional');
    if (isMultiDayTrack) {
      spanEntries.push({ start, end, item });
    } else {
      const key = `${start}:${end}`;
      const existing = dailyBuckets.get(key);
      if (existing) existing.items.push(item);
      else dailyBuckets.set(key, { start, end, items: [item] });
    }
  }

  // 贪心区间着色：把跨日预订（住宿链、租车等）塞进最少的不重叠纵列
  spanEntries.sort((a, b) => {
    // 同类连续项优先排在同一轨（如连续几家酒店接龙），再按开始日期与跨度排
    if (a.start !== b.start) return a.start - b.start;
    const catRank = (c: BookingItem['category']) => (c === 'stay' ? 0 : c === 'car' ? 1 : 2);
    if (catRank(a.item.category) !== catRank(b.item.category)) return catRank(a.item.category) - catRank(b.item.category);
    return (b.end - b.start) - (a.end - a.start);
  });

  const rawLanes: { lastEnd: number; items: { start: number; end: number; items: BookingItem[] }[] }[] = [];
  for (const entry of spanEntries) {
    let target = rawLanes.find(l => l.lastEnd < entry.start);
    if (!target) {
      target = { lastEnd: -1, items: [] };
      rawLanes.push(target);
    }
    target.items.push({ start: entry.start, end: entry.end, items: [entry.item] });
    target.lastEnd = entry.end;
  }

  return {
    daily: packBucketsIntoLane([...dailyBuckets.values()]),
    spanLanes: rawLanes.map(l => packBucketsIntoLane(l.items)),
    outside,
  };
}

/** 只用真实凭证（passes）；没有凭证时不再拿确认号伪造二维码，确认号在格子里直接显示可复制 */
function passListFor(item: BookingItem): PassAttachment[] {
  return item.passes ?? [];
}

export function BookingsTab({
  days,
  bookings,
  places,
}: {
  days: TripDay[];
  bookings: BookingItem[];
  places: Record<string, Place>;
}) {
  const [filter, setFilter] = useState<FilterKey>('all');
  const [activePass, setActivePass] = useState<{ booking: BookingItem; passes: PassAttachment[] } | null>(null);
  const [expandedId, setExpandedId] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string>('');
  const matrixWrapRef = useRef<HTMLDivElement>(null);
  const [scrollState, setScrollState] = useState({ scrollable: false, atEnd: true });

  const dayDates = useMemo(() => days.map(d => d.date), [days]);

  const counts = useMemo(() => ({
    all: bookings.length,
    todo: bookings.filter(b => b.status === 'todo').length,
    booked: bookings.filter(b => b.status === 'booked').length,
  }), [bookings]);

  const { daily, spanLanes, outside } = useMemo(
    () => buildUnifiedLanes(bookings, dayDates),
    [bookings, dayDates],
  );

  const allLanes = useMemo(
    () => [
      { key: 'daily', isPrimary: true, map: daily },
      ...spanLanes.map((map, idx) => ({ key: `span-${idx}`, isPrimary: false, map })),
    ],
    [daily, spanLanes],
  );

  useEffect(() => {
    const el = matrixWrapRef.current;
    if (!el) return;
    const sync = () => {
      const scrollable = el.scrollWidth > el.clientWidth + 2;
      const atEnd = !scrollable || el.scrollLeft + el.clientWidth >= el.scrollWidth - 2;
      setScrollState(prev => (prev.scrollable === scrollable && prev.atEnd === atEnd ? prev : { scrollable, atEnd }));
    };
    sync();
    el.addEventListener('scroll', sync, { passive: true });
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(sync) : null;
    ro?.observe(el);
    window.addEventListener('resize', sync);
    return () => {
      el.removeEventListener('scroll', sync);
      ro?.disconnect();
      window.removeEventListener('resize', sync);
    };
  }, [spanLanes.length, days.length, filter]);

  const copyConf = (item: BookingItem) => {
    if (!item.confirmation) return;
    navigator.clipboard?.writeText(item.confirmation).then(() => {
      setCopiedId(item.id);
      window.setTimeout(() => setCopiedId(''), 1600);
    }).catch(() => {});
  };

  const matchesFilter = (item: BookingItem) => {
    if (filter === 'all') return true;
    return item.status === filter;
  };

  const renderItem = (item: BookingItem, showDate = false) => {
    const passes = passListFor(item);
    const dim = !matchesFilter(item);
    const expanded = expandedId === item.id;
    return (
      <div
        key={item.id}
        className={`m-item status-${item.status}${item.alert ? ` alert-${item.alert}` : ''}${dim ? ' is-dim' : ''}`}
      >
        <div className="m-top">
          <span className={`status-badge status-${item.status}`}>{item.statusLabel}</span>
          {(showDate || item.time) && <span className="m-time">{[showDate && item.date, item.time].filter(Boolean).join(' · ')}</span>}
        </div>

        <div className="m-title">
          {item.url ? (
            <a href={item.url} target="_blank" rel="noreferrer">
              {item.title} <ExternalLink size={11} />
            </a>
          ) : item.title}
        </div>

        {item.price && <div className="m-price">{item.price}</div>}

        <div className="m-actions">
          {passes.length > 0 && (
            <button
              type="button"
              className="pass-btn"
              onClick={() => setActivePass({ booking: item, passes })}
            >
              <PassIcon kind={passes[0].kind} />
              <span>{passes.every(p => p.kind === 'qr') ? t('book.qr') : t('book.pass')}{passes.length > 1 ? ` ×${passes.length}` : ''}</span>
            </button>
          )}
          {item.confirmation && (
            <button
              type="button"
              className="code-link"
              onClick={() => copyConf(item)}
              title={t('book.copyConf')}
            >
              <span>{item.confirmation}</span>
              {copiedId === item.id ? <Check size={11} /> : <Copy size={11} />}
            </button>
          )}
          <button
            type="button"
            className="detail-btn"
            onClick={() => setExpandedId(expanded ? '' : item.id)}
            aria-expanded={expanded}
          >
            <span>{expanded ? t('book.less') : t('book.more')}</span>
            {expanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
          </button>
        </div>

        {expanded && (
          <div className="m-detail">
            {item.subtitle && <div className="m-sub"><Linked text={item.subtitle} /></div>}
            {item.cancelDeadline && <div className="m-cancel"><Linked text={t('book.cancel', { text: item.cancelDeadline })} /></div>}
            <p><Linked text={item.notes} /></p>
            {item.places?.map(key => places[key] && <PlaceLine key={key} place={places[key]} />)}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="tab-stack">
      <div className="filter-bar" role="tablist" aria-label={t('book.filterAria')}>
        {(
          [
            ['all', t('book.all', { n: counts.all })],
            ['todo', t('book.todo', { n: counts.todo })],
            ['booked', t('book.booked', { n: counts.booked })],
          ] as [FilterKey, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={filter === key}
            className={`filter-pill${filter === key ? ' active' : ''}${key === 'todo' && counts.todo > 0 ? ' has-todo' : ''}`}
            onClick={() => setFilter(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {spanLanes.length > 0 && scrollState.scrollable && (
        <button
          type="button"
          className="matrix-scroll-hint"
          onClick={() => {
            const el = matrixWrapRef.current;
            if (!el) return;
            el.scrollTo({ left: scrollState.atEnd ? 0 : el.scrollWidth, behavior: 'smooth' });
          }}
        >
          <span>{t('book.scrollHint')}</span>
          <ArrowRight size={13} aria-hidden="true" />
        </button>
      )}

      <div className="matrix-shell" data-scroll-more={scrollState.scrollable && !scrollState.atEnd ? 'true' : undefined}>
        <div className="matrix-wrap" ref={matrixWrapRef}>
          <table
            className={`booking-matrix${spanLanes.length ? ' has-lanes' : ''}`}
            style={{ '--lanes': spanLanes.length } as CSSProperties}
          >
            <colgroup>
              <col className="col-date" />
              <col className="col-daily" />
              {spanLanes.map((_, idx) => (
                <col key={idx} className="col-lane" />
              ))}
            </colgroup>
            <thead>
              <tr>
                <th className="col-date">{t('book.date')}</th>
                <th colSpan={allLanes.length}>{t('book.plan')}</th>
              </tr>
            </thead>
            <tbody>
              {days.map((day, rowIdx) => (
                <tr key={day.date}>
                  <th scope="row" className="cell-date">
                    <b>{day.date}</b>
                    <small>{day.weekday}{day.shortTag ? ` · ${day.shortTag}` : ''}</small>
                  </th>
                  {allLanes.map(lane => {
                    const slot = lane.map.get(rowIdx);
                    if (slot === 'covered') return null;
                    if (!slot) {
                      return <td key={lane.key} className="cell-empty" />;
                    }
                    const isSpan = slot.rowSpan > 1;
                    return (
                      <td
                        key={lane.key}
                        rowSpan={slot.rowSpan}
                        className={`cell-booked${lane.isPrimary ? ' is-daily' : ' is-lane'}${isSpan ? ' is-span' : ''}`}
                      >
                        <div className="cell-stack">
                          {slot.items.map(item => renderItem(item))}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {outside.length > 0 && (
        <section className="outside-bookings">
          <h3>{t('book.outside')}</h3>
          <div className="cell-stack">{outside.map(item => renderItem(item, true))}</div>
        </section>
      )}

      {activePass && (
        <PassModal
          booking={activePass.booking}
          passes={activePass.passes}
          onClose={() => setActivePass(null)}
        />
      )}
    </div>
  );
}
