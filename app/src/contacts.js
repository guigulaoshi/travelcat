// 行程里的普通文字（备注、清单、提示……）中的电话、邮箱认出来做成链接。
// 识别规则的源头是平台的 platform/lib/agent/chat.js（phonesIn、mailsIn）：模板要能脱离平台单独用，所以照抄一份。
// 下面「照抄」这段一个字都不单独改，先改源头再抄过来；test/contacts.test.mjs 拦着两边不一样。
// 认：+国家码开头的；北美 (905) 555-0138、905-555-0141、1-800-…（区号和局号都以 2–9 开头，要有分隔）；国内手机号（能连着写）、带区号短横的固话、400 / 800
// 不认：没分隔的一串数字（除国内手机号）、夹在别的数字、字母、网址、小数里的；前面紧挨着写明是订单号、单号、确认号、版本的（+ 开头的不管）
// —— 照抄开始 ——
const PHONE_RE = /(?<![\w+/.:=#@%$¥€-]|[\d)][ \t])(?:\+\d{1,3}(?:[ .-]?\(\d{1,4}\)|[ .-]?\d{1,4})(?:[ .-]?\d{2,4}){1,4}|(?:1[ .-]?)?\([2-9]\d{2}\) ?[2-9]\d{2}[ .-]\d{4}|(?:1[ .-])?[2-9]\d{2}([ .-])[2-9]\d{2}\1\d{4}|1[3-9]\d(?:\d{8}|([ -])\d{4}\2\d{4})|(?:0\d{2,3}-|\(0\d{2,3}\) ?)(?:\d{7,8}|\d{3,4}[ -]\d{4})|[48]00-(?:\d{3}-\d{4}|\d{4}-\d{3}|\d{7}))(?![\w%/@]|[.:-]\d|[ \t]\d)/g;
const NOT_PHONE = /(?:订单|单号|编号|运单|快递|确认|票号|会员|账号|卡号|流水|版本|端口|\b(?:order|booking|ref(?:erence)?|confirmation|tracking|ticket|invoice|account|member|version|port|id|no|pnr))\s*(?:号码?|码|#|no\.?|number|id|code)?\s*[.:：#是为]*\s*$/i;
function phonesIn(s) {
  const out = [];
  for (const m of String(s || '').matchAll(PHONE_RE)) {
    const digits = m[0].replace(/\D/g, ''), intl = m[0][0] === '+';
    if (digits.length > 15 || (intl && digits.length < 8)) continue;
    if (!intl && NOT_PHONE.test(s.slice(Math.max(0, m.index - 30), m.index))) continue;
    out.push({ at: m.index, text: m[0], tel: (intl ? '+' : '') + digits });
  }
  return out;
}
const MAIL_RE = /(?<![\w.+/:@-])[\w.+-]+@(?:[a-z0-9-]+\.)+[a-z]{2,}(?![\w@/:-])/gi;
const mailsIn = s => [...String(s || '').matchAll(MAIL_RE)].map(m => ({ at: m.index, text: m[0], href: `mailto:${m[0]}` }));
// —— 照抄结束 ——

export { phonesIn, mailsIn };

/** 一段文字拆成 [文字 | { text, href }]：邮箱优先，和邮箱叠着的号码不要 */
export function splitContacts(s) {
  const text = String(s ?? ''), mails = mailsIn(text);
  const hits = [...mails, ...phonesIn(text).filter(p => !mails.some(m => p.at < m.at + m.text.length && m.at < p.at + p.text.length))].sort((a, b) => a.at - b.at);
  const parts = [];
  let pos = 0;
  for (const h of hits) {
    if (h.at > pos) parts.push(text.slice(pos, h.at));
    parts.push({ text: h.text, href: h.href || `tel:${h.tel}` });
    pos = h.at + h.text.length;
  }
  if (pos < text.length) parts.push(text.slice(pos));
  return parts;
}

/** 地点的 Google 地图网址：有地址用「名称 + 地址」查，没有就用坐标 */
export function mapsSearch(place) {
  const address = place.address?.trim();
  return `https://www.google.com/maps/search/?${new URLSearchParams({ api: '1', query: address ? `${place.name} ${address}` : place.pos.join(',') })}`;
}
