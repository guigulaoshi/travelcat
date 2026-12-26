// 看到哪了（页签、日期、滚动位置）：页面自动刷新、重新打开时回到原处。只在这次会话里记（sessionStorage），按行程分开
import { localDay } from './dates.js';

export interface TripView { tab?: string; date?: string; y?: number; on?: string }

const key = (tripId: string) => `catbox-trip-view:${location.pathname}:${tripId}`;

export function readView(tripId: string): TripView {
  try {
    const v = JSON.parse(sessionStorage.getItem(key(tripId)) || 'null');
    if (!v || typeof v !== 'object') return {};
    // 选中的日期隔天作废：第二天打开重新落到「今天」
    return v.on === localDay() ? v : { tab: v.tab };
  } catch { return {}; }
}

export function saveView(tripId: string, patch: TripView) {
  try { sessionStorage.setItem(key(tripId), JSON.stringify({ ...readView(tripId), ...patch, on: localDay() })); } catch { /* 存不了就不记 */ }
}
