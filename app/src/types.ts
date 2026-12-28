export type Kind = 'act' | 'travel' | 'buffer' | 'free';
export type Mode = 'drive' | 'walk' | 'subway' | 'shuttle' | 'flight';

export interface Place {
  name: string;
  pos: [number, number];
  /** 可选：地址（地点卡显示，并用于导航） */
  address?: string;
  /** 可选：地点备注（营业时间、停车、入口等） */
  note?: string;
  /** 可选：电话 */
  phone?: string;
}

export interface Leg {
  from: string;
  to: string;
  mode: Mode;
  route?: string;
}

export interface Segment {
  start: string;
  end: string;
  kind: Kind;
  label: string;
  note?: string;
  place?: string;
  leg?: Leg;
  bookingId?: string;
  passLabels?: string[];
}

export interface TzShift {
  fromMinute: number;
  offsetHours: number;
  label: string;
}

export interface DayOption {
  place: string;
  note: string;
}

export interface TripDay {
  date: string;
  weekday: string;
  shortTag?: string;
  theme?: 'flight' | 'highlight' | 'city' | 'flex';
  part?: string;
  clock: string;
  tzShift?: TzShift;
  departLabel: string;
  returnLabel: string;
  title: string;
  tip?: string;
  segments: Segment[];
  options?: DayOption[];
  /** 可选：看哪个地点（places 的 key）的天气；不写就取当晚落脚处 */
  weatherPlace?: string;
}

/** scripts/weather.mjs 写的一天天气：温度摄氏度、降水毫米、降雪厘米、降水概率百分比、WMO 天气代码 */
export interface DayWeather {
  date: string;
  place: string;
  code?: number;
  max?: number;
  min?: number;
  pop?: number;
  rain?: number;
  snow?: number;
  fetchedAt?: string;
}

export interface WeatherData {
  source: string;
  updatedAt: string;
  days: Record<string, DayWeather>;
}

export interface PassAttachment {
  label: string;
  kind: 'qr' | 'barcode' | 'pdf' | 'image';
  value?: string;
  src?: string;
  hint?: string;
  /** 可选：票面编号等辅助信息（如 Ticket ID），显示在二维码下方 */
  meta?: string;
}

export type BookingCategory = 'flight' | 'stay' | 'car' | 'dining' | 'ticket';
export type BookingStatus = 'booked' | 'todo' | 'optional' | 'free';

export interface BookingItem {
  id: string;
  category: BookingCategory;
  date: string;
  startDate?: string;
  endDate?: string;
  time?: string;
  title: string;
  subtitle?: string;
  status: BookingStatus;
  statusLabel: string;
  alert?: 'watch' | 'urgent';
  price?: string;
  confirmation?: string;
  cancelDeadline?: string;
  url?: string;
  notes: string;
  /** 关联的地点 key（对应 places），用于在地图上点地点时显示这项预订与二维码 */
  places?: string[];
  passes?: PassAttachment[];
}

export interface ChecklistItem {
  id: string;
  text: string;
  detail?: string;
  defaultDone?: boolean;
  tag?: string;
}

export interface ChecklistGroup {
  id: string;
  title: string;
  items: ChecklistItem[];
}

export interface EmergencyContact {
  title: string;
  number?: string;
  tel?: string;
  detail: string;
  url?: string;
}

export interface BudgetCategory {
  label: string;
  amount: string;
  amountNum: number;
  status: 'paid' | 'booked' | 'onsite' | 'estimate';
  statusLabel: string;
  detail: string;
}

export interface BudgetSaving {
  title: string;
  before: string;
  after: string;
  saved: string;
  note?: string;
}

export interface TripData {
  id: string;
  /** 行程数据用的语言（zh / en），界面没别的语言来源时跟它走 */
  lang?: 'zh' | 'en';
  title: string;
  /** 可选：第一天的完整日期 YYYY-MM-DD（取天气预报用来定年份） */
  startDate?: string;
  durationLabel: string;
  dateRange: string;
  travelers: string;
  updatedAt: string;
  budgetHeadline: string;
  calendarDates: string[];
  places: Record<string, Place>;
  days: TripDay[];
  bookings: BookingItem[];
  checklist: ChecklistGroup[];
  emergency: EmergencyContact[];
  budget: {
    headline: string;
    currencyNote: string;
    links?: { label: string; url: string }[];
    categories: BudgetCategory[];
  };
}

export type RouteTable = Record<string, { min: number; km: number; path: [number, number][] }>;
