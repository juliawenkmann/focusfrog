// The owner's own entries on the Calendar page: a word, a colour and, if they like, a photo
// (a holiday, a day trip, something to look forward to). Life, not work: they have days, not
// hours, and the photo shows at a glance what is coming. Synced like todos (sync/model.ts,
// key `lifeEvents`); the photo lives in the owner's cloud only (sync/calendarPhotos.ts). Pure
// functions.
import moment from 'moment';

export type LifeEventKind = 'holiday' | 'trip' | 'event';

export interface LifeEvent {
  id: string;
  title: string;
  // Entries used to be one of three kinds, each with its colour. Kept for those entries.
  kind: LifeEventKind;
  // The colour picked for it ("#039be5"); '' for an entry from before colours: its kind's.
  color: string;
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
// This device's copy of them (localStorage), kept by the Calendar page.
export const LIFE_EVENTS_LOCAL_KEY = 'focusfrog.lifeEvents.v1';

// The kinds entries once had, with the colour each gives an entry without its own.
export const LIFE_EVENT_KINDS: { value: LifeEventKind; label: string; color: string }[] = [
  { value: 'holiday', label: 'Holiday', color: '#039be5' },
  { value: 'trip', label: 'Day trip', color: '#f4511e' },
  { value: 'event', label: 'Event', color: '#0b8043' },
];

// The colours an entry can have: Google Calendar's eleven, by their names there. A colour
// says what an entry is (`meaning`), so the calendar can be read at a glance. The two that
// say nothing are no longer offered; entries that have one keep it. `ink` is the colour of
// words written on it (dark on the light ones).
export const EVENT_COLORS: { name: string; value: string; ink: string; meaning: string }[] = [
  { name: 'Peacock', value: '#039be5', ink: '#ffffff', meaning: 'Holiday' },
  { name: 'Basil', value: '#0b8043', ink: '#ffffff', meaning: 'Event' },
  { name: 'Sage', value: '#33b679', ink: '#1f2937', meaning: 'Social' },
  { name: 'Tomato', value: '#d50000', ink: '#ffffff', meaning: 'Deadline' },
  { name: 'Tangerine', value: '#f4511e', ink: '#ffffff', meaning: 'Trip' },
  { name: 'Banana', value: '#f6bf26', ink: '#1f2937', meaning: 'Appointment' },
  { name: 'Grape', value: '#8e24aa', ink: '#ffffff', meaning: 'Birthday' },
  { name: 'Blueberry', value: '#3f51b5', ink: '#ffffff', meaning: 'Info' },
  { name: 'Graphite', value: '#616161', ink: '#ffffff', meaning: 'Other' },
  { name: 'Flamingo', value: '#e67c73', ink: '#1f2937', meaning: '' },
  { name: 'Lavender', value: '#7986cb', ink: '#ffffff', meaning: '' },
];
// What a new entry starts with: an event.
export const DEFAULT_EVENT_COLOR = '#0b8043';

const DATE = 'YYYY-MM-DD';
const COLOR = /^#[0-9a-f]{6}$/;
const PHOTO_ID = /^calendar-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const isDate = (value: unknown): value is string =>
  typeof value === 'string' && moment(value, DATE, true).isValid();

export function lifeEventKind(kind: unknown) {
  return LIFE_EVENT_KINDS.find(each => each.value === kind) || LIFE_EVENT_KINDS[2];
}

// The colour an entry is drawn in: its own, or the one of the kind it once had.
export function lifeEventColor(event: Pick<LifeEvent, 'color' | 'kind'>): string {
  return event.color || lifeEventKind(event.kind).color;
}

// What an entry is, by its colour: "Holiday", "Deadline"; '' for a colour without a meaning.
export function lifeEventMeaning(event: Pick<LifeEvent, 'color' | 'kind'>): string {
  const color = lifeEventColor(event);
  return EVENT_COLORS.find(each => each.value === color)?.meaning || '';
}

// The colour of words on an entry's colour.
export function lifeEventInk(color: string): string {
  const known = EVENT_COLORS.find(each => each.value === color);
  return known ? known.ink : '#ffffff';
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
  const color = typeof event.color === 'string' ? event.color.toLowerCase() : '';
  const known: LifeEvent = {
    id,
    title,
    kind: lifeEventKind(event.kind).value,
    color: COLOR.test(color) ? color : '',
    from: event.from,
    to,
    photoId: isCalendarPhotoId(event.photoId) ? event.photoId : '',
    notes: typeof event.notes === 'string' ? event.notes : '',
    createdAt,
    updatedAt: typeof event.updatedAt === 'string' ? event.updatedAt : createdAt,
  };
  // What a later version of the app adds to an entry is kept (after the fields above, in a
  // fixed order), not dropped on the way back to the cloud.
  const extras = event as Record<string, unknown>;
  const kept = known as unknown as Record<string, unknown>;
  Object.keys(extras)
    .filter(key => !(key in known))
    .sort()
    .forEach(key => {
      kept[key] = extras[key];
    });
  return known;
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

// A copy of the app from before entries had colours saves them back without one, and the
// cloud's copy then lacks it. This device's own copy still knows the colour of an entry that
// has not changed since (the same updatedAt): it is put back.
export function restoreColors(cloud: LifeEvent[], local: LifeEvent[]): LifeEvent[] {
  const known = new Map(local.map(event => [event.id, event]));
  return cloud.map(event => {
    const mine = known.get(event.id);
    return !event.color && mine && mine.color && mine.updatedAt === event.updatedAt
      ? { ...event, color: mine.color }
      : event;
  });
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
