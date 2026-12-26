import type { MouseEvent } from 'react';

/** 整行可点、里面又有链接的：点在链接上只开链接。键盘走行里的按钮，它的点击会冒上来 */
export const unlessLink = (act: () => void) => (e: MouseEvent) => { if (!(e.target as Element).closest('a')) act(); };
