import type { RouteTable, TripData, WeatherData } from './types';
import { t } from './i18n';

declare global {
  interface Window {
    __TRIP_DATA__?: TripData;
    __TRIP_ROUTES__?: RouteTable;
    __TRIP_WEATHER__?: WeatherData | null;
    catboxTone?: (mode: 'dark' | 'light') => void;
  }
}

export async function loadTripBundle(): Promise<{ trip: TripData; routes: RouteTable; weather: WeatherData | null }> {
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

  let weather = window.__TRIP_WEATHER__;
  if (weather === undefined) {
    try {
      const res = await fetch('./weather.json', { cache: 'no-store' });
      weather = res.ok ? ((await res.json()) as WeatherData) : null;
    } catch {
      weather = null;
    }
  }

  const days = weather?.days;
  return { trip, routes, weather: days && typeof days === 'object' && !Array.isArray(days) ? weather ?? null : null };
}
