import { useEffect, useRef } from 'react';

// 外壳的返回（安卓返回键、边缘返回手势）先关最上面那层浮层：开着的按先后排着，开关时报给外壳；
// 外壳同源的直接调 window.catboxPageBack()（关掉了回 true），不同源的发 { catbox: 'back' } 来
const layers: { current: () => void }[] = [];
const report = () => { try { window.top?.postMessage({ catbox: 'overlay', open: layers.length > 0 }, '*'); } catch {} };
const pageBack = () => {
  const top = layers.at(-1);
  top?.current();
  return !!top;
};
(window as unknown as { catboxPageBack: () => boolean }).catboxPageBack = pageBack;
window.addEventListener('message', e => { if (e.data?.catbox === 'back') pageBack(); });

// 画了浮层的组件调它：open 时算开着一层，返回时调 close
export function useBackClose(open: boolean, close: () => void) {
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => {
    if (!open) return;
    layers.push(latest);
    report();
    return () => { layers.splice(layers.indexOf(latest), 1); report(); };
  }, [open]);
}
