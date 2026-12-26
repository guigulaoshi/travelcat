import { t } from '../i18n';
import { ExternalLink } from 'lucide-react';
import type { TripData } from '../types';
import { Linked } from './Linked';

const statusColor: Record<string, string> = {
  paid: '#2ea07b',
  booked: '#38a3b8',
  onsite: '#d99a2b',
  estimate: '#8868d4',
};

export function BudgetTab({ budget }: { budget: TripData['budget'] }) {
  const totalNum = budget.categories.reduce((sum, c) => sum + c.amountNum, 0) || 1;

  return (
    <div className="tab-stack">
      <section className="section-block budget-total-section">
        <span className="tiny-label">{t('budget.total')}</span>
        <strong className="budget-big">{budget.headline}</strong>
        <div className="stacked-bar" aria-hidden="true">
          {budget.categories.map(cat => (
            <span
              key={cat.label}
              style={{
                width: `${Math.max(4, (cat.amountNum / totalNum) * 100)}%`,
                backgroundColor: statusColor[cat.status] || '#38a3b8',
              }}
              title={`${cat.label}：${cat.amount}`}
            />
          ))}
        </div>
        <div className="budget-legend">
          <span><i style={{ background: statusColor.paid }} />{t('budget.paid')}</span>
          <span><i style={{ background: statusColor.booked }} />{t('budget.booked')}</span>
          <span><i style={{ background: statusColor.onsite }} />{t('budget.onsite')}</span>
          <span><i style={{ background: statusColor.estimate }} />{t('budget.estimate')}</span>
        </div>
      </section>

      <section className="section-block">
        <h2 className="section-heading">{t('budget.items')}</h2>
        <ul className="budget-list">
          {budget.categories.map(cat => (
            <li key={cat.label} className="budget-row">
              <div className="budget-row-main">
                <div className="budget-row-title">
                  <i className="dot" style={{ background: statusColor[cat.status] || '#38a3b8' }} />
                  <strong>{cat.label}</strong>
                  <span className={`mini-pill status-${cat.status}`}>{cat.statusLabel}</span>
                </div>
                <small><Linked text={cat.detail} /></small>
              </div>
              <b className="budget-row-amount">{cat.amount}</b>
            </li>
          ))}
        </ul>
      </section>

      <p className="footnote">
        <Linked text={budget.currencyNote} />
        {budget.links?.map(l => (
          <a key={l.url} href={l.url} target="_blank" rel="noreferrer" className="inline-link">
            {l.label} <ExternalLink size={12} />
          </a>
        ))}
      </p>
    </div>
  );
}
