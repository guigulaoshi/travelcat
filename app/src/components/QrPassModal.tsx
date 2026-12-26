import { t } from '../i18n';
import { useBackClose } from '../back';
import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Check, ChevronLeft, ChevronRight, Copy, ExternalLink, FileText, X } from 'lucide-react';
import type { BookingItem, PassAttachment } from '../types';

export function QrSvg({ value, size = 220 }: { value: string; size?: number }) {
  const [svg, setSvg] = useState<string>('');
  const [failed, setFailed] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    setFailed(false);
    setSvg('');
    QRCode.toString(value, { type: 'svg', margin: 2, width: size, color: { dark: '#111827', light: '#ffffff' } })
      .then(str => { if (active) { setFailed(false); setSvg(str); } })
      .catch(() => { if (active) { setSvg(''); setFailed(true); } });
    return () => { active = false; };
  }, [value, size]);

  if (failed) return <div className="qr-loading">{t('qr.failed')}</div>;
  if (!svg) return <div className="qr-loading">{t('qr.loading')}</div>;
  return <div className="qr-svg" dangerouslySetInnerHTML={{ __html: svg }} />;
}

/** 缩略二维码 / 凭证小卡（地点卡里用），点击打开全屏扫码 */
export function PassThumb({ pass, onOpen }: { pass: PassAttachment; onOpen: () => void }) {
  return (
    <button type="button" className="pass-thumb" onClick={onOpen} aria-label={t('qr.show', { label: pass.label })}>
      <span className="pass-thumb-art">
        {pass.kind === 'qr' && pass.value && !pass.src && <QrSvg value={pass.value} size={120} />}
        {(pass.kind === 'qr' || pass.kind === 'image' || pass.kind === 'barcode') && pass.src && <img src={pass.src} alt="" />}
        {pass.kind === 'barcode' && !pass.src && <strong className="pass-thumb-code">{pass.value}</strong>}
        {pass.kind === 'pdf' && <FileText size={28} />}
      </span>
      <span className="pass-thumb-label" translate="no">{pass.label}</span>
    </button>
  );
}

export function PassModal({
  booking,
  passes,
  startIndex = 0,
  onClose,
}: {
  booking: BookingItem;
  passes: PassAttachment[];
  startIndex?: number;
  onClose: () => void;
}) {
  const [index, setIndex] = useState(() => Math.min(Math.max(0, startIndex), Math.max(0, passes.length - 1)));
  const [copied, setCopied] = useState(false);
  const touchX = useRef<number | null>(null);
  const total = passes.length;
  const pass = passes[index];

  const go = (delta: number) => {
    if (total < 2) return;
    setCopied(false);
    setIndex(i => (i + delta + total) % total);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  useBackClose(!!pass, onClose);

  if (!pass) return null;

  const codeToCopy = pass.value || booking.confirmation || '';
  const copyCode = () => {
    if (!codeToCopy) return;
    navigator.clipboard?.writeText(codeToCopy).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }).catch(() => {});
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={pass.label} onClick={onClose}>
      <div className="pass-sheet" onClick={e => e.stopPropagation()}>
        <div className="pass-sheet-head">
          <div>
            <span className="pass-sheet-kicker">{booking.date}{booking.time ? ` · ${booking.time}` : ''}</span>
            <h3 translate="no">{booking.title}</h3>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('qr.close')}>
            <X size={18} />
          </button>
        </div>

        {total > 1 && (
          <div className="pass-tabs" role="tablist" aria-label={t('qr.switch')}>
            {passes.map((p, i) => (
              <button
                key={i}
                type="button"
                role="tab"
                aria-selected={i === index}
                className={`pass-tab${i === index ? ' active' : ''}`}
                onClick={() => { setCopied(false); setIndex(i); }}
              >
                <span translate="no">{p.label}</span>
              </button>
            ))}
          </div>
        )}

        <div
          className="pass-stage"
          onTouchStart={e => { touchX.current = e.touches.length === 1 ? e.touches[0].clientX : null; }}
          onTouchEnd={e => {
            if (touchX.current === null) return;
            const dx = e.changedTouches[0].clientX - touchX.current;
            touchX.current = null;
            if (Math.abs(dx) > 45) go(dx < 0 ? 1 : -1);
          }}
        >
          {total > 1 && (
            <div className="pass-count">{t('qr.page', { i: index + 1, n: total })} · <b translate="no">{pass.label}</b></div>
          )}

          {pass.kind === 'qr' && pass.src && (
            <img className="pass-img" src={pass.src} alt={pass.label} />
          )}
          {pass.kind === 'qr' && !pass.src && pass.value && (
            <QrSvg value={pass.value} size={260} />
          )}
          {pass.kind === 'barcode' && pass.src && (
            <img className="pass-img barcode" src={pass.src} alt={pass.label} />
          )}
          {pass.kind === 'barcode' && !pass.src && (
            <div className="pass-code-card">
              <strong className="pass-code-big">{pass.value || booking.confirmation}</strong>
            </div>
          )}
          {pass.kind === 'image' && pass.src && (
            <img className="pass-img" src={pass.src} alt={pass.label} />
          )}
          {pass.kind === 'pdf' && pass.src && (
            <div className="pass-pdf-box">
              <FileText size={36} />
              <p>{pass.label}</p>
              <a className="primary-btn" href={pass.src} target="_blank" rel="noreferrer">
                {t('qr.openPdf')} <ExternalLink size={15} />
              </a>
            </div>
          )}

          {pass.meta && <div className="pass-meta" translate="no">{pass.meta}</div>}

          {codeToCopy && (
            <div className="pass-code-row">
              <code translate="no">{codeToCopy}</code>
              <button type="button" className="chip-btn" onClick={copyCode}>
                {copied ? <><Check size={14} /> {t('qr.copied')}</> : <><Copy size={14} /> {t('qr.copy')}</>}
              </button>
            </div>
          )}

          {total > 1 && (
            <div className="pass-nav">
              <button type="button" className="pass-nav-btn" onClick={() => go(-1)} aria-label={t('qr.prev')}>
                <ChevronLeft size={18} /> {t('qr.prev')}
              </button>
              <span className="pass-dots" aria-hidden="true">
                {passes.map((_, i) => <i key={i} className={i === index ? 'on' : undefined} />)}
              </span>
              <button type="button" className="pass-nav-btn" onClick={() => go(1)} aria-label={t('qr.next')}>
                {t('qr.next')} <ChevronRight size={18} />
              </button>
            </div>
          )}
        </div>

        <div className="pass-sheet-foot">
          {(pass.hint || booking.notes) && <p>{pass.hint || booking.notes}</p>}
        </div>
      </div>
    </div>
  );
}
