import { MapPin } from 'lucide-react';
import { mapsSearch, splitContacts } from '../contacts.js';
import type { Place } from '../types';

/** 普通文字：里面的电话、邮箱点得开。顶层打开（_top）：拨号、写信由外壳交给系统，页面不会真的换掉 */
export function Linked({ text }: { text?: string }) {
  return (
    <>
      {splitContacts(text).map((p, i) => (typeof p === 'string' ? p : (
        <a key={i} className="act-link" href={p.href} target="_top" translate="no">{p.text}</a>
      )))}
    </>
  );
}

/** 地址点开 Google 地图；没写地址的用坐标，显示 fallback */
export function AddressLink({ place, fallback }: { place: Place; fallback: string }) {
  return (
    <a className="act-link" href={mapsSearch(place)} target="_blank" rel="noreferrer" translate="no">
      {place.address?.trim() || fallback}
    </a>
  );
}

/** 预订关联的地点：名称加地址，点开 Google 地图 */
export function PlaceLine({ place }: { place: Place }) {
  return (
    <div className="place-line" translate="no">
      <MapPin size={11} aria-hidden="true" />
      <a className="act-link" href={mapsSearch(place)} target="_blank" rel="noreferrer">
        {place.name}{place.address ? ` · ${place.address}` : ''}
      </a>
      {place.phone && <span><Linked text={place.phone} /></span>}
    </div>
  );
}
