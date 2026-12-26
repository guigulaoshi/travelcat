import { t } from '../i18n';
import { useState } from 'react';
import { Check, Phone, RotateCcw, ShieldAlert } from 'lucide-react';
import { unlessLink } from '../press';
import type { ChecklistGroup, EmergencyContact } from '../types';
import { Linked } from './Linked';

export function ChecklistTab({
  groups,
  emergency,
  checked,
  onToggle,
  onReset,
}: {
  groups: ChecklistGroup[];
  emergency: EmergencyContact[];
  checked: Record<string, boolean>;
  onToggle: (id: string) => void;
  onReset: () => void;
}) {
  const [onlyTodo, setOnlyTodo] = useState(false);

  const allItems = groups.flatMap(g => g.items);
  const doneCount = allItems.filter(it => checked[it.id]).length;
  const pct = allItems.length ? Math.round((doneCount / allItems.length) * 100) : 0;

  return (
    <div className="tab-stack">
      <section className="section-block check-summary">
        <div className="check-summary-top">
          <div>
            <strong>{t('check.progress')}</strong>
            <span className="muted-inline">{t('check.count', { done: doneCount, total: allItems.length, pct })}</span>
          </div>
          <div className="check-actions">
            <button
              type="button"
              className={`text-toggle${onlyTodo ? ' active' : ''}`}
              onClick={() => setOnlyTodo(v => !v)}
            >
              {onlyTodo ? t('check.showAll') : t('check.onlyTodo')}
            </button>
            <button type="button" className="icon-btn" onClick={onReset} title={t('check.reset')} aria-label={t('check.reset')}>
              <RotateCcw size={15} />
            </button>
          </div>
        </div>
        <div className="progress-track" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <div className="progress-fill" style={{ width: `${pct}%` }} />
        </div>
      </section>

      <div className="check-groups">
        {groups.map(group => {
          const groupDone = group.items.filter(it => checked[it.id]).length;
          const visibleItems = onlyTodo ? group.items.filter(it => !checked[it.id]) : group.items;
          if (onlyTodo && visibleItems.length === 0) return null;
          return (
            <section key={group.id} className="check-group">
              <div className="check-group-head">
                <h2>{group.title}</h2>
                <span className="group-count">{groupDone}/{group.items.length}</span>
              </div>
              <ul className="check-list">
                {visibleItems.map(item => {
                  const isDone = !!checked[item.id];
                  return (
                    <li key={item.id} className={isDone ? 'done' : undefined}>
                      <div className="check-row" onClick={unlessLink(() => onToggle(item.id))}>
                        <button type="button" role="checkbox" className={`check-box${isDone ? ' on' : ''}`} aria-checked={isDone} aria-label={item.text}>
                          {isDone && <Check size={13} strokeWidth={3} />}
                        </button>
                        <span className="check-copy">
                          <span className="check-text">
                            <Linked text={item.text} />
                            {item.tag && <em className="check-tag">{item.tag}</em>}
                          </span>
                          {item.detail && <small><Linked text={item.detail} /></small>}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>

      {emergency.length > 0 && (
        <section className="section-block emergency-section">
          <div className="emergency-head">
            <ShieldAlert size={16} />
            <h2>{t('check.emergency')}</h2>
          </div>
          <div className="emergency-grid">
            {emergency.map(e => (
              <div key={e.title} className="emergency-item">
                <div className="emergency-top">
                  <strong>{e.title}</strong>
                  {e.number && (
                    e.tel ? (
                      <a className="tel-link" href={`tel:${e.tel}`} target="_top">
                        <Phone size={13} /> {e.number}
                      </a>
                    ) : <span className="tel-link"><Linked text={e.number} /></span>
                  )}
                </div>
                <p><Linked text={e.detail} /></p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
