import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { CalendarDays, CheckSquare, Printer, Ticket, Wallet } from 'lucide-react';
import { loadTripBundle } from './data';
import { t, useLang, type Key } from './i18n';
import { defaultDay } from './dates.js';
import { readView, saveView } from './view';
import { useBackClose } from './back';
import type { RouteTable, TripData, WeatherData } from './types';
import { ItineraryTab } from './components/ItineraryTab';
import { BookingsTab } from './components/BookingsTab';
import { ChecklistTab } from './components/ChecklistTab';
import { BudgetTab } from './components/BudgetTab';
import { PrintAll } from './components/PrintAll';

// 在 CatBox 里（页面在 /raw/<对话>/ 下）直接用平台给这段对话的图标，和左栏同一份；单独打开时用构建时放进来的 icon.svg
const rawChat = /^\/raw\/([^/]+)\//.exec(location.pathname)?.[1];
const brandIcon = rawChat ? `/api/chat/icon?id=${rawChat}` : './icon.svg';

type TabKey = 'itinerary' | 'bookings' | 'checklist' | 'budget';

const TABS: { key: TabKey; label: Key; icon: typeof CalendarDays }[] = [
  { key: 'itinerary', label: 'tab.itinerary', icon: CalendarDays },
  { key: 'bookings', label: 'tab.bookings', icon: Ticket },
  { key: 'checklist', label: 'tab.checklist', icon: CheckSquare },
  { key: 'budget', label: 'tab.budget', icon: Wallet },
];

const isTab = (v: unknown): v is TabKey => TABS.some(x => x.key === v);

function readTabFromHash(): TabKey {
  const h = window.location.hash.replace(/^#\/?/, '').trim();
  if (h === 'bookings' || h === 'passes') return 'bookings';
  if (h === 'checklist' || h === 'budget') return h;
  return 'itinerary';
}

export function App() {
  const [bundle, setBundle] = useState<{ trip: TripData; routes: RouteTable; weather: WeatherData | null } | null>(null);
  const [err, setErr] = useState<string>('');
  const [tab, setTab] = useState<TabKey>(readTabFromHash);
  const [dayIndex, setDayIndex] = useState(0);
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [printMenu, setPrintMenu] = useState(false);
  useBackClose(printMenu, () => setPrintMenu(false));
  useLang();

  // 打印：这一页照旧；「打印全部」挂上标记只印整趟行程那一份，打完拿掉
  const printAll = () => {
    setPrintMenu(false);
    document.documentElement.classList.add('print-everything');
    const done = () => { document.documentElement.classList.remove('print-everything'); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    // 等菜单收起、二维码画好再打
    setTimeout(() => window.print(), 50);
  };
  // 有的浏览器打完不报 afterprint：印这一页前先把「全部」的标记摘掉
  const printPage = () => { setPrintMenu(false); document.documentElement.classList.remove('print-everything'); setTimeout(() => window.print(), 50); };
  useEffect(() => {
    if (!printMenu) return;
    const off = (e: Event) => { if (!(e.target as Element)?.closest?.('.print-wrap')) setPrintMenu(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setPrintMenu(false); };
    document.addEventListener('pointerdown', off);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', off); document.removeEventListener('keydown', esc); };
  }, [printMenu]);

  useEffect(() => {
    // 浅色也写上 light：样式里「系统深色且没说 light 就变深」，删掉属性就落回系统的深色
    const apply = (mode: string) => {
      if (mode === 'dark' || mode === 'light') document.documentElement.setAttribute('data-mode', mode);
      else document.documentElement.removeAttribute('data-mode');
    };
    window.catboxTone = apply;
    const onMsg = (e: MessageEvent) => { if (e.data?.catbox === 'tone') apply(e.data.tone); };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, []);

  useEffect(() => {
    loadTripBundle()
      .then(res => {
        // 上次看到哪就回到哪：地址里写明了页签的听地址的；没记住看哪天时，旅行期间打开今天，其余第一天
        const seen = readView(res.trip.id), at = res.trip.days.findIndex(d => d.date === seen.date);
        if (!window.location.hash && isTab(seen.tab)) { setTab(seen.tab); showTabInUrl(seen.tab); }
        setDayIndex(at >= 0 ? at : defaultDay(res.trip));
        setBundle(res);
        document.title = `${res.trip.title} · ${res.trip.durationLabel}`;
        const storageKey = `catbox-trip-check:${res.trip.id}`;
        const defaults: Record<string, boolean> = {};
        for (const g of res.trip.checklist) {
          for (const it of g.items) if (it.defaultDone) defaults[it.id] = true;
        }
        try {
          const saved = JSON.parse(localStorage.getItem(storageKey) || 'null');
          setChecked(saved && typeof saved === 'object' ? { ...defaults, ...saved } : defaults);
        } catch {
          setChecked(defaults);
        }
      })
      .catch(e => setErr(String(e?.message || e)));
  }, []);

  useEffect(() => {
    const onHash = () => setTab(readTabFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // 滚动位置：内容画好先回到记住的地方，再开始记。框还藏着（没有高度）时滚不动，等它露出来、高度撑开再滚
  const tripId = bundle?.trip.id;
  useLayoutEffect(() => {
    if (!tripId) return;
    const y = readView(tripId).y || 0;
    let restored = false, saveRaf = 0, restoreRaf = 0, tries = 0;
    // 外壳把 iframe 设为 display:none 时，Chromium 会立刻把 scrollY 归零但 innerHeight 仍留着旧值，必须同步看 frameElement 高度
    const hiddenFrame = () => {
      try { return !!window.frameElement && window.frameElement.getBoundingClientRect().height === 0; } catch { return false; }
    };
    // 换了页签、自己滑过，就不再往回滚
    const settle = () => { restored = true; if (restoreRaf) { cancelAnimationFrame(restoreRaf); restoreRaf = 0; } };
    const restore = () => {
      if (restored || !window.innerHeight || hiddenFrame()) return;
      if (!y) { restored = true; return; }
      window.scrollTo({ top: y, behavior: 'instant' as ScrollBehavior });
      if (Math.abs(window.scrollY - y) <= 2) {
        restored = true;
        return;
      }
      if (!restoreRaf && tries++ < 20) {
        restoreRaf = requestAnimationFrame(() => { restoreRaf = 0; restore(); });
      }
    };
    const save = () => {
      if (!restored || !window.innerHeight || hiddenFrame() || saveRaf) return;
      saveRaf = requestAnimationFrame(() => {
        saveRaf = 0;
        if (restored && window.innerHeight && document.documentElement.clientHeight && !hiddenFrame()) {
          saveView(tripId, { y: Math.round(window.scrollY) });
        }
      });
    };
    restore();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(restore) : null;
    ro?.observe(document.documentElement);
    if (document.body) ro?.observe(document.body);
    window.addEventListener('resize', restore);
    document.addEventListener('visibilitychange', restore);
    window.addEventListener('scroll', save, { passive: true });
    const byHand = ['wheel', 'touchmove', 'pointerdown', 'keydown', 'hashchange'];
    for (const n of byHand) window.addEventListener(n, settle, { passive: true });
    return () => { if (saveRaf) cancelAnimationFrame(saveRaf); if (restoreRaf) cancelAnimationFrame(restoreRaf); for (const n of byHand) window.removeEventListener(n, settle); ro?.disconnect(); window.removeEventListener('resize', restore); document.removeEventListener('visibilitychange', restore); window.removeEventListener('scroll', save); };
  }, [tripId]);

  const showTabInUrl = (next: TabKey) => {
    const targetHash = next === 'itinerary' ? '#/' : `#/${next}`;
    if (window.location.hash !== targetHash) window.history.replaceState(null, '', targetHash);
  };

  const chooseDay = (next: number) => {
    setDayIndex(next);
    if (bundle) saveView(bundle.trip.id, { date: bundle.trip.days[next].date });
  };

  const switchTab = (next: TabKey) => {
    setTab(next);
    showTabInUrl(next);
    if (bundle) saveView(bundle.trip.id, { tab: next, y: 0 });
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const toggleCheck = (id: string) => {
    if (!bundle) return;
    setChecked(prev => {
      const next = { ...prev, [id]: !prev[id] };
      try { localStorage.setItem(`catbox-trip-check:${bundle.trip.id}`, JSON.stringify(next)); } catch {}
      return next;
    });
  };

  const resetCheck = () => {
    if (!bundle) return;
    const defaults: Record<string, boolean> = {};
    for (const g of bundle.trip.checklist) {
      for (const it of g.items) if (it.defaultDone) defaults[it.id] = true;
    }
    setChecked(defaults);
    try { localStorage.removeItem(`catbox-trip-check:${bundle.trip.id}`); } catch {}
  };

  const stats = useMemo(() => {
    if (!bundle) return { booked: 0, requiredTotal: 0, todoCount: 0, checkDone: 0, checkTotal: 0 };
    const required = bundle.trip.bookings.filter(b => b.status === 'booked' || b.status === 'todo');
    const booked = required.filter(b => b.status === 'booked').length;
    const todoCount = required.filter(b => b.status === 'todo').length;
    const allChecks = bundle.trip.checklist.flatMap(g => g.items);
    const checkDone = allChecks.filter(it => checked[it.id]).length;
    return { booked, requiredTotal: required.length, todoCount, checkDone, checkTotal: allChecks.length };
  }, [bundle, checked]);

  if (err) {
    return <main className="app-shell"><div className="error-box">{t('load.failed')}</div></main>;
  }
  if (!bundle) {
    return <main className="app-shell"><div className="cb-loading cb-page" /></main>;
  }

  const { trip, routes, weather } = bundle;

  return (
    <>
    <PrintAll trip={trip} checked={checked} />
    <div className="app-shell">
      <header className="compact-header">
        <div className="header-row">
          <div className="brand-block">
            <img className="brand-icon" src={brandIcon} alt="" width={38} height={38} onError={e => { if (!e.currentTarget.src.endsWith('/icon.svg')) e.currentTarget.src = './icon.svg'; }} />
            <div className="brand-copy" translate="no">
              <h1>{trip.title}</h1>
              <div className="brand-sub">
                <div>
                  <span>{trip.durationLabel}</span>
                  <span>{trip.dateRange}</span>
                  <span>{trip.travelers}</span>
                </div>
              </div>
            </div>
          </div>
          <div className="print-wrap">
            <button type="button" className="icon-btn print-btn" onClick={() => setPrintMenu(v => !v)} title={t('print.title')} aria-label={t('print.title')} aria-haspopup="menu" aria-expanded={printMenu}>
              <Printer size={16} />
            </button>
            {printMenu && (
              <div className="print-menu" role="menu">
                <button type="button" role="menuitem" onClick={printPage}>{t('print.page')}</button>
                <button type="button" role="menuitem" onClick={printAll}>{t('print.all')}</button>
              </div>
            )}
          </div>
        </div>

        <div className="stat-strip">
          <button type="button" className="stat-cell" onClick={() => switchTab('budget')}>
            <span className="stat-label">{t('stat.budget')}</span>
            <strong translate="no" title={trip.budgetHeadline}>{trip.budgetHeadline}</strong>
          </button>
          <button type="button" className="stat-cell" onClick={() => switchTab('bookings')}>
            <span className="stat-label">{t('stat.bookings')}</span>
            <strong>
              {stats.booked}/{stats.requiredTotal}
              {stats.todoCount > 0 && <em className="stat-warn"> · {t('stat.todo', { n: stats.todoCount })}</em>}
            </strong>
          </button>
          <button type="button" className="stat-cell" onClick={() => switchTab('checklist')}>
            <span className="stat-label">{t('stat.checklist')}</span>
            <strong>{t('stat.done', { done: stats.checkDone, total: stats.checkTotal })}</strong>
          </button>
        </div>
      </header>

      <nav className="tab-nav" role="tablist" aria-label={t('tabs.aria')}>
        {TABS.map(tb => {
          const Icon = tb.icon;
          const active = tab === tb.key;
          return (
            <button
              key={tb.key}
              type="button"
              role="tab"
              aria-selected={active}
              className={`tab-btn${active ? ' active' : ''}`}
              onClick={() => switchTab(tb.key)}
            >
              <Icon size={15} className="tab-ico" />
              <span>{t(tb.label)}</span>
              {tb.key === 'bookings' && stats.todoCount > 0 && (
                <span className="tab-dot" aria-label={t('tab.todoAria', { n: stats.todoCount })}>{stats.todoCount}</span>
              )}
            </button>
          );
        })}
      </nav>

      <main className="main-area" translate="no">
        {tab === 'itinerary' && (
          <ItineraryTab key={trip.id} index={dayIndex} onDay={chooseDay} days={trip.days} places={trip.places} routes={routes} calendarDates={trip.calendarDates} bookings={trip.bookings} weather={weather} />
        )}
        {tab === 'bookings' && <BookingsTab days={trip.days} bookings={trip.bookings} places={trip.places} />}
        {tab === 'checklist' && (
          <ChecklistTab
            groups={trip.checklist}
            emergency={trip.emergency}
            checked={checked}
            onToggle={toggleCheck}
            onReset={resetCheck}
          />
        )}
        {tab === 'budget' && <BudgetTab budget={trip.budget} />}
      </main>

      <footer className="app-footer">
        <span translate="no">
          {t('footer.updated', { title: trip.title, date: '\u0000' }).split('\u0000').map((part, i) => (
            <span key={i}>{i > 0 && <span className="nobr">{trip.updatedAt}</span>}{part}</span>
          ))}
        </span>
        <span>{t('footer.brand')}</span>
      </footer>
    </div>
    </>
  );
}
