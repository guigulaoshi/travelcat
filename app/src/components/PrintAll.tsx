import { t } from '../i18n';
import type { TripData } from '../types';
import { formatMinutes, kindName, modeLabel, segLength } from './ItineraryTab';
import { QrSvg } from './QrPassModal';
import { AddressLink, Linked } from './Linked';

// 「打印全部」：整趟行程排成一份随身带的纸（或 PDF）——封面、每天的时间轴、全部预订连凭证、行前清单、紧急联系、预算。
// 平时藏着，点「打印全部」时只印这一份（见 styles.css 的 @media print）
export function PrintAll({ trip, checked }: { trip: TripData; checked: Record<string, boolean> }) {
  const now = new Date();
  const today = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, '0')).join('-');
  return (
    <div className="print-all" translate="no">
      <header className="pa-cover">
        <h1>{trip.title}</h1>
        <p>{trip.durationLabel} · {trip.dateRange} · {trip.travelers}</p>
        <p>{t('stat.budget')} · {trip.budgetHeadline}</p>
        <small>{t('print.generated', { date: today })}</small>
      </header>

      <h2>{t('print.days')}</h2>
      {trip.days.map(day => (
        <section key={day.date} className="pa-day">
          <h3>{day.date} {day.weekday} · {day.title}</h3>
          <table className="pa-timeline">
            <tbody>
              {day.segments.map((seg, i) => {
                const placeId = seg.leg?.to ?? seg.place;
                const place = placeId ? trip.places[placeId] : undefined;
                return (
                  <tr key={i}>
                    <td className="pa-time">{seg.start}–{seg.end}<small>{formatMinutes(segLength(seg))}</small></td>
                    <td className="pa-kind">{seg.leg ? modeLabel(seg.leg.mode) : kindName(seg.kind)}</td>
                    <td>
                      <b>{seg.label}</b>
                      {seg.note && <div><Linked text={seg.note} /></div>}
                      {place?.address && <div className="pa-muted"><AddressLink place={place} fallback="" />{place.phone && <> · <Linked text={place.phone} /></>}</div>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {day.tip && <p className="pa-tip"><Linked text={day.tip} /></p>}
          {day.options && day.options.length > 0 && (
            <ul className="pa-options">
              {day.options.map(o => <li key={o.place}><Linked text={t('map.opt', { name: `${trip.places[o.place]?.name ?? o.place} · ${o.note}` })} /></li>)}
            </ul>
          )}
        </section>
      ))}

      <h2>{t('tab.bookings')}</h2>
      {trip.bookings.map(b => (
        <section key={b.id} className="pa-booking">
          <h3>{b.title} <span className="pa-status">{b.statusLabel}</span></h3>
          <div className="pa-muted">{b.date}{b.time ? ` · ${b.time}` : ''}{b.subtitle ? ` · ${b.subtitle}` : ''}</div>
          {(b.confirmation || b.price || b.cancelDeadline) && (
            <dl className="pa-facts">
              {b.confirmation && <><dt>{t('place.conf')}</dt><dd>{b.confirmation}</dd></>}
              {b.price && <><dt>{t('place.price')}</dt><dd>{b.price}</dd></>}
              {b.cancelDeadline && <><dt>{t('place.cancel')}</dt><dd>{b.cancelDeadline}</dd></>}
            </dl>
          )}
          {b.notes && <p><Linked text={b.notes} /></p>}
          {b.url && <div className="pa-muted pa-url">{b.url}</div>}
          {(b.passes ?? []).some(p => (p.kind === 'qr' && (p.value || p.src)) || (p.kind === 'image' && p.src) || (p.kind === 'barcode' && (p.src || p.value))) && (
            <div className="pa-passes">
              {(b.passes ?? []).map((p, i) => (
                <figure key={i}>
                  {p.kind === 'qr' && p.value && !p.src && <QrSvg value={p.value} size={150} />}
                  {(p.kind === 'qr' || p.kind === 'image' || p.kind === 'barcode') && p.src && <img src={p.src} alt="" />}
                  {p.kind === 'barcode' && !p.src && p.value && <div className="pa-code">{p.value}</div>}
                  <figcaption>{p.label}{p.meta ? ` · ${p.meta}` : ''}</figcaption>
                </figure>
              ))}
            </div>
          )}
        </section>
      ))}

      <h2>{t('tab.checklist')}</h2>
      {trip.checklist.map(g => (
        <section key={g.id} className="pa-check">
          <h3>{g.title}</h3>
          <ul>
            {g.items.map(it => (
              <li key={it.id}><span className="pa-box">{checked[it.id] ? '☑' : '☐'}</span> <Linked text={it.text} />{it.detail ? <span className="pa-muted"> — <Linked text={it.detail} /></span> : null}</li>
            ))}
          </ul>
        </section>
      ))}

      {trip.emergency.length > 0 && (
        <>
          <h2>{t('print.emergency')}</h2>
          <ul className="pa-emergency">
            {trip.emergency.map((c, i) => <li key={i}><b>{c.title}</b>{c.number ? <> <Linked text={c.number} /></> : ''} — <Linked text={c.detail} /></li>)}
          </ul>
        </>
      )}

      <h2>{t('tab.budget')}</h2>
      <table className="pa-budget">
        <tbody>
          {trip.budget.categories.map(c => (
            <tr key={c.label}><td>{c.label}</td><td>{c.amount}</td><td>{c.statusLabel}</td><td className="pa-muted"><Linked text={c.detail} /></td></tr>
          ))}
          <tr className="pa-total"><td>{t('budget.total')}</td><td colSpan={3}>{trip.budget.headline}</td></tr>
        </tbody>
      </table>
      {trip.budget.currencyNote && <p className="pa-muted"><Linked text={trip.budget.currencyNote} /></p>}
    </div>
  );
}
