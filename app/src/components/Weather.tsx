import { Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudSnow, CloudSun, Sun } from 'lucide-react';
import { t, type Key } from '../i18n';
import type { DayWeather } from '../types';

/** WMO 天气代码归成几类：图标和文字都按类走 */
export function weatherKind(code?: number) {
  if (code == null) return 'cloudy';
  if (code === 0) return 'clear';
  if (code <= 2) return 'partly';
  if (code === 3) return 'cloudy';
  if (code === 45 || code === 48) return 'fog';
  if (code >= 51 && code <= 57) return 'drizzle';
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code >= 95) return 'storm';
  return 'cloudy';
}

const ICONS = { clear: Sun, partly: CloudSun, cloudy: Cloud, fog: CloudFog, drizzle: CloudDrizzle, rain: CloudRain, snow: CloudSnow, storm: CloudLightning };

export function WeatherIcon({ w, size = 14 }: { w: DayWeather; size?: number }) {
  const Icon = ICONS[weatherKind(w.code)];
  return <Icon size={size} strokeWidth={2} aria-hidden="true" />;
}

const deg = (v?: number) => (v == null ? '–' : `${Math.round(v)}°`);

/** 日历格里的一小行：图标 + 最高温 */
export function WeatherMini({ w }: { w?: DayWeather }) {
  if (!w) return null;
  return (
    <span className="cal-wx" title={t(`wx.${weatherKind(w.code)}` as Key)}>
      <WeatherIcon w={w} size={11} />
      {deg(w.max)}
    </span>
  );
}

/** 当天标题下的天气条：天气、最低~最高温（摄氏度）、降水概率、降水量和降雪 */
export function WeatherBar({ w, updatedAt }: { w?: DayWeather; updatedAt?: string }) {
  if (!w) return null;
  const amount = [
    w.rain ? t('wx.rainMm', { n: w.rain }) : '',
    w.snow ? t('wx.snowCm', { n: w.snow }) : '',
  ].filter(Boolean).join(' · ');
  const fetchedAt = typeof w.fetchedAt === 'string' ? w.fetchedAt : updatedAt;
  const at = typeof fetchedAt === 'string' ? new Date(fetchedAt) : null;
  const stamp = at && !Number.isNaN(at.getTime()) ? [at.getMonth() + 1, at.getDate()].map(n => String(n).padStart(2, '0')).join('/') : '';
  return (
    <div className={`day-weather wx-${weatherKind(w.code)}`}>
      <span className="wx-main"><WeatherIcon w={w} size={16} />{t(`wx.${weatherKind(w.code)}` as Key)}</span>
      <span className="wx-temp">{deg(w.min)} ~ {deg(w.max)}C</span>
      {w.pop != null && <span className="wx-pop">{t('wx.pop', { n: w.pop })}</span>}
      {amount && <span className="wx-amt">{amount}</span>}
      {stamp && <span className="wx-src">{t('wx.updated', { date: stamp })}</span>}
    </div>
  );
}
