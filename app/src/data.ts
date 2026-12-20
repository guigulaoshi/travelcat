import type { RouteTable, TripData } from './types';
import { t } from './i18n';

declare global {
  interface Window {
    __TRIP_DATA__?: TripData;
    __TRIP_ROUTES__?: RouteTable;
    catboxTone?: (mode: 'dark' | 'light') => void;
  }
}

export async function loadTripBundle(): Promise<{ trip: TripData; routes: RouteTable }> {
  let trip = window.__TRIP_DATA__;
  let routes = window.__TRIP_ROUTES__;

  if (!trip) {
    const res = await fetch('./trip.json', { cache: 'no-store' });
    if (!res.ok) throw new Error(t('load.fetchFailed', { status: res.status }));
    trip = (await res.json()) as TripData;
  }

  if (!routes) {
    try {
      const res = await fetch('./routes.json', { cache: 'no-store' });
      routes = res.ok ? ((await res.json()) as RouteTable) : {};
    } catch {
      routes = {};
    }
  }

  return { trip, routes };
}
