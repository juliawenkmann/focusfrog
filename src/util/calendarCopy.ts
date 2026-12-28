// The copy of the Mac's calendar entries in the owner's cloud, for the devices that have no
// calendars of their own (the phone). Only what the owner imports is in it. One record for
// each month, so that a changed appointment rewrites its month and nothing else, and one with
// the calendars. Pure functions.
import moment from 'moment';
import type { CalendarEntry, CalendarFeed, CalendarInfo } from '~/util/calendarEntries';
import { normalizeCalendarFeed } from '~/util/calendarEntries';
import { birthdayItems, CalendarImport, calendarItemId } from '~/util/calendarOverview';

// The record that is no month: the calendars, and the days the copy covers.
export const CALENDARS_RECORD = 'calendars';
const MONTH = /^\d{4}-\d{2}$/;
// What one month holds at most (see validCalendarMonth in firebase/firestore.rules).
const MAX_ENTRIES = 1000;

interface CopiedEntry {
  calendarId: string;
  title: string;
  location: string;
  start: string;
  end: string;
  allDay: boolean;
  busy: boolean;
  // Seen to come back every year, which takes all the years: said here, not worked out again.
  birthday: boolean;
}

interface CopiedCalendar extends CalendarInfo {
  // What is imported from it: everything or only its birthdays.
  taken: CalendarImport;
}

export type CalendarCopy = Record<string, Record<string, unknown>>;

const monthOf = (entry: CalendarEntry) =>
  entry.allDay ? entry.start.slice(0, 7) : moment(entry.start).format('YYYY-MM');

const inOrder = (a: CopiedEntry, b: CopiedEntry) =>
  a.start.localeCompare(b.start) ||
  a.end.localeCompare(b.end) ||
  a.title.localeCompare(b.title) ||
  a.calendarId.localeCompare(b.calendarId);

// The records for what the Mac has now, from the month `first` on. A month that is in the
// cloud (`stored`) and has nothing any more is emptied: a deleted appointment goes there too.
export function calendarCopy(
  feed: CalendarFeed,
  imports: Record<string, CalendarImport>,
  first: string,
  stored: CalendarCopy
): CalendarCopy {
  const birthdays = birthdayItems(feed.events, feed.calendars);
  const months: Record<string, CopiedEntry[]> = {};
  Object.keys(stored)
    .filter(id => MONTH.test(id))
    .forEach(id => {
      months[id] = [];
    });
  feed.events.forEach(entry => {
    const taken = imports[entry.calendarId] || 'none';
    const birthday = birthdays.has(calendarItemId(entry));
    if (taken === 'none' || (taken === 'birthdays' && !birthday)) return;
    const month = monthOf(entry);
    if (month < first) return;
    (months[month] = months[month] || []).push({
      calendarId: entry.calendarId,
      title: entry.title,
      location: entry.location,
      start: entry.start,
      end: entry.end,
      allDay: entry.allDay,
      busy: entry.busy,
      birthday,
    });
  });
  const calendars: CopiedCalendar[] = feed.calendars
    .filter(calendar => (imports[calendar.id] || 'none') !== 'none')
    .map(({ id, title, color, source }) => ({ id, title, color, source, taken: imports[id] }));
  return {
    [CALENDARS_RECORD]: { calendars, entries: [] },
    ...Object.fromEntries(
      Object.entries(months).map(([month, entries]) => [
        month,
        { calendars: [], entries: entries.sort(inOrder).slice(0, MAX_ENTRIES) },
      ])
    ),
  };
}

// The copy as the Calendar page reads the Mac's own answer, with what is taken from each
// calendar; null when there is none.
export function readCalendarCopy(
  value: unknown
): { feed: CalendarFeed; imports: Record<string, CalendarImport> } | null {
  const copy = (value && typeof value === 'object' ? value : {}) as CalendarCopy;
  const calendars = copy[CALENDARS_RECORD]?.calendars;
  if (!Array.isArray(calendars)) return null;
  const events = Object.keys(copy)
    .filter(id => MONTH.test(id))
    .sort()
    .flatMap(month => {
      const entries = copy[month].entries;
      return (Array.isArray(entries) ? entries : []).map((entry, index) => ({
        ...entry,
        // Named by its place: the Mac's own ids can change without the entry changing.
        id: `${entry?.birthday === true ? 'birthday:' : ''}${month}-${index}@copy`,
      }));
    });
  return {
    feed: normalizeCalendarFeed({ status: 'granted', from: '', to: '', calendars, events }),
    imports: Object.fromEntries(
      (calendars as CopiedCalendar[]).map(each => [
        each?.id,
        each?.taken === 'birthdays' ? 'birthdays' : 'all',
      ])
    ),
  };
}
