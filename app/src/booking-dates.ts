import type { BookingItem } from './types';

export function resolveBookingSpan(item: BookingItem, dayDates: string[]): [number, number] | null {
  if (item.startDate) {
    const s = dayDates.indexOf(item.startDate);
    if (s < 0) return null;
    const e = item.endDate ? dayDates.indexOf(item.endDate) : s;
    return [s, e >= s ? e : s];
  }
  const matches = item.date.match(/\d{2}\/\d{2}/g);
  if (!matches || matches.length === 0) return null;
  const s = dayDates.indexOf(matches[0]);
  if (s < 0) return null;
  if (matches.length >= 2 && /[→–-]/.test(item.date)) {
    const lastIdx = dayDates.indexOf(matches[matches.length - 1]);
    if (lastIdx > s) {
      return [s, item.category === 'stay' ? lastIdx - 1 : lastIdx];
    }
  }
  return [s, s];
}

