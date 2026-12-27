// The owner's own entries on the Calendar page: a holiday, a day trip, something to look
// forward to. Life, not work: they have days, not hours, and can carry a photo so the year
// shows at a glance what is coming. Synced like todos (sync/model.ts, key `lifeEvents`); the
// photo lives in the owner's cloud only (sync/calendarPhotos.ts). Pure functions.
import moment from 'moment';

export type LifeEventKind = 'holiday' | 'trip' | 'event';

export interface LifeEvent {
  id: string;
  title: string;
  kind: LifeEventKind;
  // First and last day (YYYY-MM-DD), both included.
  from: string;
  to: string;
  // '' for none, else the id of its photo in the owner's cloud.
  photoId: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export const LIFE_EVENTS_KEY = 'lifeEvents';

// Each kind has its own colour on the calendar.
export const LIFE_EVENT_KINDS: { value: LifeEventKind; label: string; color: string }[] = [
  { value: 'holiday', label: 'Holiday', color: '#0ea5e9' },
  { value: 'trip', label: 'Day trip', color: '#10b981' },
  { value: 'event', label: 'Event', color: '#f43f5e' },
];

const DATE = 'YYYY-MM-DD';
const PHOTO_ID = /^calendar-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const isDate = (value: unknown): value is string =>
  typeof value === 'string' && moment(value, DATE, true).isValid();

export function lifeEventKind(kind: unknown) {
  return LIFE_EVENT_KINDS.find(each => each.value === kind) || LIFE_EVENT_KINDS[2];
}

// The photos of events share the vision board's photo store under their own ids.
export const isCalendarPhotoId = (id: unknown): id is string =>
  typeof id === 'string' && PHOTO_ID.test(id);

export function newCalendarPhotoId(): string {
  return `calendar-${crypto.randomUUID()}`;
}

export function newLifeEventId(): string {
  return `life-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function normalizeLifeEvent(value: unknown): LifeEvent | null {
  const event = value as Partial<LifeEvent> | null;
  if (!event || typeof event !== 'object') return null;
  const id = typeof event.id === 'string' ? event.id : '';
  const title = typeof event.title === 'string' ? event.title.trim() : '';
  if (!id || !title || !isDate(event.from)) return null;
  // An end before the start is a slip of the hand: it becomes a single day.
  const to = isDate(event.to) && event.to >= event.from ? event.to : event.from;
  const createdAt = typeof event.createdAt === 'string' ? event.createdAt : '';
  return {
    id,
    title,
    kind: lifeEventKind(event.kind).value,
    from: event.from,
    to,
    photoId: isCalendarPhotoId(event.photoId) ? event.photoId : '',
    notes: typeof event.notes === 'string' ? event.notes : '',
    createdAt,
    updatedAt: typeof event.updatedAt === 'string' ? event.updatedAt : createdAt,
  };
}

// What was stored, read safely, in the order of the calendar.
export function normalizeLifeEvents(value: unknown): LifeEvent[] {
  const byId = new Map<string, LifeEvent>();
  (Array.isArray(value) ? value : []).forEach(each => {
    const event = normalizeLifeEvent(each);
    if (event) byId.set(event.id, event);
  });
  return Array.from(byId.values()).sort(
    (a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to) || a.id.localeCompare(b.id)
  );
}

// This device's copy and the Mac server's: every event of either, the newer of two.
export function mergeLifeEvents(local: LifeEvent[], server: LifeEvent[]): LifeEvent[] {
  const newest = new Map<string, LifeEvent>();
  [...server, ...local].forEach(event => {
    const known = newest.get(event.id);
    if (!known || event.updatedAt >= known.updatedAt) newest.set(event.id, event);
  });
  return normalizeLifeEvents(Array.from(newest.values()));
}

export function lifeEventDays(event: Pick<LifeEvent, 'from' | 'to'>): number {
  return moment(event.to, DATE).diff(moment(event.from, DATE), 'days') + 1;
}

// "Aug 3 – 14, 2027", "Dec 28, 2026 – Jan 3, 2027", "Sat, May 8, 2027".
export function lifeEventWhen(event: Pick<LifeEvent, 'from' | 'to'>): string {
  const from = moment(event.from, DATE);
  const to = moment(event.to, DATE);
  if (event.from === event.to) return from.format('ddd, MMM D, YYYY');
  if (from.year() !== to.year())
    return `${from.format('MMM D, YYYY')} – ${to.format('MMM D, YYYY')}`;
  return from.month() === to.month()
    ? `${from.format('MMM D')} – ${to.format('D, YYYY')}`
    : `${from.format('MMM D')} – ${to.format('MMM D, YYYY')}`;
}
