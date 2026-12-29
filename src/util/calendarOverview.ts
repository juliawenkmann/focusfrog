// The Calendar page: a year, a month or a week at a glance. What is on a day comes from the
// owner's own entries (a word, a colour, a photo), the Mac's calendars with their birthdays,
// Feiertage and holidays, and the todos. Days gone by show what was done (the todos finished
// that day); days to come show what is due. Time blocks are not here: they are Time
// Blocking's. The page only reads all this. Pure functions, so the rules can be tested on
// their own.
import moment from 'moment';
import { minutesToTime, timeToMinutes } from '~/util/calendarBlocks';
import {
  allDayEntriesOn,
  CalendarEntry,
  CalendarInfo,
  timedCalendarOccurrences,
} from '~/util/calendarEntries';
import { isBirthdayEvent, isBirthdayOn, isCalendarOf, samePerson } from '~/util/birthdays';
import { EVENT_COLORS, LifeEvent, lifeEventColor, lifeEventMeaning } from '~/util/lifeEvents';
import { feiertage } from '~/util/timeOff';
import { INBOX_PROJECT_COLOR, TodoProject } from '~/util/todoProjects';
import type { UniversityDate } from '~/util/universityDates';

export type OverviewMode = 'year' | 'month' | 'week';
export const OVERVIEW_MODES: OverviewMode[] = ['year', 'month', 'week'];

const DATE = 'YYYY-MM-DD';

const day = (date: string) => moment(date, DATE);

export function isOverviewMode(value: unknown): value is OverviewMode {
  return OVERVIEW_MODES.includes(value as OverviewMode);
}

/* Ranges */

// Monday of the ISO week `date` is in.
export function weekStart(date: string): string {
  return day(date).startOf('isoWeek').format(DATE);
}

export function datesFrom(first: string, count: number): string[] {
  const start = day(first);
  return Array.from({ length: count }, (_value, index) =>
    start.clone().add(index, 'days').format(DATE)
  );
}

export interface MonthWeek {
  // ISO week number, and the Monday it starts on.
  week: number;
  start: string;
  days: { date: string; inMonth: boolean }[];
}

// The weeks (Monday first) that hold the month `date` is in: four to six rows.
export function monthWeeks(date: string): MonthWeek[] {
  const first = day(date).startOf('month');
  const month = first.month();
  const last = first.clone().endOf('month');
  const weeks: MonthWeek[] = [];
  for (
    let cursor = first.clone().startOf('isoWeek');
    cursor.isSameOrBefore(last);
    cursor.add(1, 'week')
  ) {
    const start = cursor.format(DATE);
    weeks.push({
      week: cursor.isoWeek(),
      start,
      days: datesFrom(start, 7).map(each => ({
        date: each,
        inMonth: day(each).month() === month,
      })),
    });
  }
  return weeks;
}

// The first day of each month of the year `date` is in.
export function yearMonths(date: string): string[] {
  const year = day(date).year();
  return Array.from({ length: 12 }, (_value, month) => moment([year, month, 1]).format(DATE));
}

// Every day the view shows: the week, the month's weeks (with the days of the months next
// to it), or the whole year.
export function overviewDates(mode: OverviewMode, anchor: string): string[] {
  if (mode === 'week') return datesFrom(weekStart(anchor), 7);
  if (mode === 'month') return monthWeeks(anchor).flatMap(week => week.days.map(each => each.date));
  const first = day(anchor).startOf('year');
  return datesFrom(first.format(DATE), first.isLeapYear() ? 366 : 365);
}

// The same day a week, month or year on (Jan 31 goes to the last day of February).
export function shiftAnchor(mode: OverviewMode, anchor: string, steps: number): string {
  return day(anchor).add(steps, mode).format(DATE);
}

// Does the week, month or year around `anchor` hold `date`?
export function rangeHolds(mode: OverviewMode, anchor: string, date: string): boolean {
  if (mode === 'week') return weekStart(anchor) === weekStart(date);
  return anchor.slice(0, mode === 'year' ? 4 : 7) === date.slice(0, mode === 'year' ? 4 : 7);
}

export function overviewTitle(mode: OverviewMode, anchor: string): string {
  if (mode === 'year') return day(anchor).format('YYYY');
  if (mode === 'month') return day(anchor).format('MMMM YYYY');
  const first = day(weekStart(anchor));
  const last = first.clone().add(6, 'days');
  if (first.year() !== last.year()) {
    return `${first.format('MMM D, YYYY')} – ${last.format('MMM D, YYYY')}`;
  }
  return first.month() === last.month()
    ? `${first.format('MMM D')} – ${last.format('D, YYYY')}`
    : `${first.format('MMM D')} – ${last.format('MMM D, YYYY')}`;
}

// "Weeks 49–53", or "Weeks 53, 1–4" for a month that starts in the last week of the old year.
export function weekNumbersLabel(weeks: number[]): string {
  const runs: number[][] = [];
  weeks.forEach(week => {
    const run = runs[runs.length - 1];
    if (run && week === run[run.length - 1] + 1) run.push(week);
    else runs.push([week]);
  });
  const label = runs
    .map(run => (run.length > 1 ? `${run[0]}–${run[run.length - 1]}` : `${run[0]}`))
    .join(', ');
  return `${weeks.length === 1 ? 'Week' : 'Weeks'} ${label}`;
}

// "Week 53", for the line under a week's title.
export function weekLabel(anchor: string): string {
  return `Week ${day(anchor).isoWeek()}`;
}

// The period in view in a few words, for the button between the arrows: "2027", "Mar 2027",
// "Week 53, 2026" (a week belongs to the year most of its days are in).
export function periodLabel(mode: OverviewMode, anchor: string): string {
  if (mode === 'year') return day(anchor).format('YYYY');
  if (mode === 'month') return day(anchor).format('MMM YYYY');
  return `${weekLabel(anchor)}, ${day(anchor).isoWeekYear()}`;
}

/* What is on a day */

// The fields of a todo the calendar needs (todos are kept by the Todos page).
export interface OverviewTodo {
  id: string;
  title: string;
  projectId: string;
  dueDate: string;
  dueTime: string;
  completed: boolean;
  // Comes back by itself (daily, weekly, ...).
  repeats: boolean;
  // When it was last finished ('' if never, or if it was opened again). A repeating todo
  // keeps only its latest time, so earlier ones cannot be shown.
  doneAt: string;
}

export function calendarTodos(value: unknown): OverviewTodo[] {
  const text = (field: unknown) => (typeof field === 'string' ? field : '');
  return (Array.isArray(value) ? value : [])
    .filter(todo => todo && typeof todo.id === 'string' && typeof todo.title === 'string')
    .map(todo => {
      const completed = Boolean(todo.completed);
      const repeats = text(todo.repeat) !== '' && todo.repeat !== 'none';
      return {
        id: todo.id,
        title: todo.title,
        projectId: text(todo.projectId),
        dueDate: text(todo.dueDate),
        dueTime: text(todo.dueTime),
        completed,
        repeats,
        doneAt: completed ? text(todo.completedAt) : repeats ? text(todo.lastCompletedAt) : '',
      };
    });
}

// life: one of the owner's own entries (util/lifeEvents.ts).
export type OverviewItemKind = 'life' | 'calendar' | 'todo';

export interface OverviewItem {
  key: string;
  kind: OverviewItemKind;
  title: string;
  color: string;
  // No time of day: an all-day calendar entry, or a todo due "that day".
  allDay: boolean;
  startMinute: number;
  endMinute: number;
  // "09:00–10:30", "All day", "Due 14:00", "Due".
  time: string;
  // The project or calendar it belongs to ("Birthday" for a birthday), and the place.
  source: string;
  location: string;
  repeating: boolean;
  // A calendar entry that is a birthday (see birthdayItems).
  birthday: boolean;
  // The own entry, calendar entry or todo this is (the same on each of its days).
  ref: string;
  // What shows or hides it (see overviewFilters).
  filter: string;
  // An all-day calendar entry: how many days it lasts. 1 for everything else.
  spanDays: number;
  // A todo that was finished on this day (not one that is due).
  done: boolean;
  // An own entry's photo ('' for none, and for everything else).
  photoId: string;
}

export interface OverviewDay {
  date: string;
  // All day first, then by start time.
  items: OverviewItem[];
  feiertag: string;
  holiday: boolean;
}

export interface OverviewSources {
  // The owner's own entries.
  events: LifeEvent[];
  // The dates of the university year (util/universityDates.ts).
  university?: UniversityDate[];
  todos: OverviewTodo[];
  projects: TodoProject[];
  // The Mac's calendar entries: all of them, not only those of the days asked for, so that
  // an entry can be seen to come back every year.
  entries: CalendarEntry[];
  calendars: CalendarInfo[];
  // What is taken from each calendar, by its id (see calendarImport).
  imports: Record<string, CalendarImport>;
  // What the page's filters hide: the keys of overviewFilters.
  hidden: string[];
  // The days off (see util/timeOff), but for those of own Holiday entries, which say it
  // themselves.
  holidays: Set<string>;
  // Today, and when a day starts ("04:00"): a todo finished at 01:00 was done the day before.
  todayKey: string;
  startOfDay: string;
}

/* Filters: what the page shows */

// Own entries whose colour has no meaning. The others have a switch for each meaning.
export const FILTER_LIFE = 'life';
// Birthdays, from whichever calendar (see birthdayItems).
export const FILTER_BIRTHDAYS = 'birthdays';
// The switch an own entry is behind: that of its meaning ("life:Holiday"), and for a birthday
// the one the calendars' birthdays have.
export function lifeFilter(event: LifeEvent): string {
  const meaning = lifeEventMeaning(event);
  if (meaning === 'Birthday') return FILTER_BIRTHDAYS;
  return meaning ? `${FILTER_LIFE}:${meaning}` : FILTER_LIFE;
}
// Todos, done and due. The heading of a day's own list is the same switch.
export const FILTER_TODOS = 'todos';
// Feiertage and holidays.
export const FILTER_DAYS_OFF = 'daysOff';
export const calendarFilter = (calendarId: string) => `calendar:${calendarId}`;

/* Which colour a day takes when several things are on it */

// From the strongest: nothing beats a deadline, and everything beats a birthday (a day off
// too, see dayEvent). Between them, what is fixed to one day comes before what goes on for
// many: a concert still shows in the middle of a holiday, whose other days keep its colour.
// Then own entries that say little, the Mac's calendars, and what is only good to know.
const ANY_CALENDAR = 'calendar';
const COLOR_ORDER = [
  ...['Deadline', 'Appointment', 'Event', 'Social', 'Trip', 'Holiday', 'Other'].map(
    meaning => `${FILTER_LIFE}:${meaning}`
  ),
  FILTER_LIFE,
  ANY_CALENDAR,
  `${FILTER_LIFE}:Info`,
  FILTER_BIRTHDAYS,
];

type Ranked = Pick<OverviewItem, 'filter' | 'birthday' | 'spanDays'>;

// An own entry of that kind, or one of the university's.
export const isDeadline = (item: Pick<OverviewItem, 'filter'>) => item.filter === COLOR_ORDER[0];

// The place of an all-day entry in that order, from 0.
export function colorRank(item: Pick<OverviewItem, 'filter'>): number {
  const place = COLOR_ORDER.indexOf(
    item.filter.startsWith('calendar:') ? ANY_CALENDAR : item.filter
  );
  return place < 0 ? COLOR_ORDER.indexOf(ANY_CALENDAR) : place;
}

// The strongest colour first; of the same kind, the longer entry.
export const byColor = (a: Ranked, b: Ranked) =>
  colorRank(a) - colorRank(b) || b.spanDays - a.spanDays;

// The same for the bands of a month and a week, where the other entries keep a line of their
// own: a long entry (and its photo) is broken by a deadline only.
export function byBand(a: Ranked, b: Ranked): number {
  const place = (item: Ranked) => (isDeadline(item) ? 0 : item.birthday ? 2 : 1);
  return place(a) - place(b) || b.spanDays - a.spanDays || colorRank(a) - colorRank(b);
}

/* The Mac's calendars: birthdays, and calendars that stay off this page */

export const BIRTHDAY_COLOR = '#8e24aa';

// What the page takes from a calendar: everything, only its birthdays, or nothing.
export type CalendarImport = 'all' | 'birthdays' | 'none';

// Calendars that start with only their birthdays taken. Named by title and account, since a
// calendar's id differs from Mac to Mac.
const BIRTHDAYS_ONLY_AT_FIRST = [
  { title: 'Arbeit', source: 'iCloud' },
  { title: 'Privat', source: 'iCloud' },
];

const sameText = (a: string, b: string) =>
  a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();

// A calendar of the public holidays. It also names the many days nobody has off (Muttertag,
// Nikolaus), so at first nothing is taken from it: the Feiertage that are days off are on
// this page anyway, with their names (util/timeOff.ts).
export const isPublicHolidays = (calendar: CalendarInfo) =>
  /feiertag|holiday/i.test(calendar.title);

// The choice made under Settings (by calendar id), or where the calendar starts.
export function calendarImport(
  calendar: CalendarInfo,
  choices: Record<string, CalendarImport>
): CalendarImport {
  if (choices[calendar.id]) return choices[calendar.id];
  if (isPublicHolidays(calendar)) return 'none';
  return BIRTHDAYS_ONLY_AT_FIRST.some(
    each => sameText(each.title, calendar.title) && sameText(each.source, calendar.source)
  )
    ? 'birthdays'
    : 'all';
}

// A calendar of birthdays: the Mac's own (from Contacts), or an account's "Geburtstage".
export const isBirthdayCalendar = (calendar: CalendarInfo) =>
  /birthday|geburtstag/i.test(calendar.title);

// The choice for each calendar, by its id. The calendars of the owner's own account (the
// address they sign in with) are the ones wanted: of the others only the birthdays are taken,
// unless chosen otherwise.
export function importsFor(
  calendars: CalendarInfo[],
  choices: Record<string, CalendarImport>,
  email = ''
): Record<string, CalendarImport> {
  return Object.fromEntries(
    calendars.map(calendar => {
      const start = calendarImport(calendar, choices);
      const other =
        Boolean(email) &&
        !choices[calendar.id] &&
        !isCalendarOf(calendar, email) &&
        !isBirthdayCalendar(calendar);
      return [calendar.id, other && start === 'all' ? 'birthdays' : start];
    })
  );
}

// A calendar of public holidays: subscribed to, or named so. Its entries come back every
// year too, and are no birthdays.
export const isHolidayCalendar = (calendar: CalendarInfo) =>
  /feiertag|holiday|ferien/i.test(calendar.title) || /subscri|abonn/i.test(calendar.source);

// Public holidays often come in a purple of their own, too close to the birthdays: on this
// page they are teal, which nothing else here is.
export const HOLIDAY_COLOR = '#0d9488';

// The colour a calendar has on this page: its own, but for the public holidays.
export const calendarColor = (calendar: CalendarInfo) =>
  isPublicHolidays(calendar) ? HOLIDAY_COLOR : calendar.color;

// What all the times a repeating entry happens have in common: the Mac's helper names each
// "<item>@<start>".
export const calendarItemId = (entry: Pick<CalendarEntry, 'id'>) => entry.id.split('@')[0];

// The entries that are birthdays, by calendarItemId: those of a birthday calendar, and every
// all-day entry of a single day that comes back each year on the same date ("Ada", every
// 14 March, in a calendar of one's own). Seen only across years, so `entries` has to be all
// the Mac has read, not one month of it. An entry of the copy in the cloud says so itself, by
// its id (util/calendarCopy.ts).
export function birthdayItems(entries: CalendarEntry[], calendars: CalendarInfo[]): Set<string> {
  const byId = new Map(calendars.map(calendar => [calendar.id, calendar]));
  const birthdays = new Set<string>();
  const dates = new Map<string, string[]>();
  entries.forEach(entry => {
    const calendar = byId.get(entry.calendarId);
    if (entry.id.startsWith('birthday:')) birthdays.add(calendarItemId(entry));
    else if (calendar && isBirthdayCalendar(calendar)) birthdays.add(calendarItemId(entry));
    else if (entry.allDay && !(calendar && isHolidayCalendar(calendar))) {
      const oneDay = day(entry.end).diff(day(entry.start), 'days') === 1;
      const item = calendarItemId(entry);
      // An item with a longer time among its times is no birthday: '' spoils its dates.
      dates.set(item, [...(dates.get(item) || []), oneDay ? entry.start : '']);
    }
  });
  dates.forEach((starts, item) => {
    const years = new Set(starts.map(start => start.slice(0, 4)));
    const sameDate = new Set(starts.map(start => start.slice(5))).size === 1;
    if (starts.length > 1 && sameDate && years.size === starts.length && !years.has('')) {
      birthdays.add(item);
    }
  });
  return birthdays;
}

export interface OverviewFilter {
  key: string;
  label: string;
  color: string;
  // What it is, for a tooltip: "Calendar from iCloud".
  hint: string;
}

// The switches above the calendar, which are its key to the colours too: one for each
// meaning the own entries have (those in use only), birthdays (where there are any), todos, days off, and one for each of the Mac's other calendars that is imported. The
// calendars of birthdays are behind the one Birthdays switch. Two calendars with the same
// name are told apart by where they come from.
export function overviewFilters(
  calendars: CalendarInfo[],
  imports: Record<string, CalendarImport> = {},
  events: LifeEvent[] = [],
  university: UniversityDate[] = []
): OverviewFilter[] {
  const used = new Set([
    ...events.map(lifeFilter),
    ...university.map(each => `${FILTER_LIFE}:${each.kind}`),
  ]);
  const shown = calendars.filter(
    calendar => !isBirthdayCalendar(calendar) && calendarImport(calendar, imports) === 'all'
  );
  const titles = new Map<string, number>();
  shown.forEach(calendar => titles.set(calendar.title, (titles.get(calendar.title) || 0) + 1));
  return [
    ...EVENT_COLORS.filter(each => used.has(`${FILTER_LIFE}:${each.meaning}`)).map(each => ({
      key: `${FILTER_LIFE}:${each.meaning}`,
      label: each.meaning,
      color: each.value,
      hint: 'What you added here yourself',
    })),
    ...(used.has(FILTER_LIFE)
      ? [
          {
            key: FILTER_LIFE,
            label: 'Without a kind',
            color: '#7986cb',
            hint: 'What you added here in a colour of its own',
          },
        ]
      : []),
    ...(used.has(FILTER_BIRTHDAYS) ||
    calendars.some(calendar => calendarImport(calendar, imports) !== 'none')
      ? [
          {
            key: FILTER_BIRTHDAYS,
            label: 'Birthdays',
            color: BIRTHDAY_COLOR,
            hint: 'From your calendars: birthdays, and what comes back every year',
          },
        ]
      : []),
    { key: FILTER_TODOS, label: 'Todos', color: '#7c3aed', hint: 'Done, and due on a day' },
    { key: FILTER_DAYS_OFF, label: 'Days off', color: '#d97706', hint: 'Feiertage and holidays' },
    ...shown.map(calendar => ({
      key: calendarFilter(calendar.id),
      label:
        (titles.get(calendar.title) || 0) > 1 && calendar.source
          ? `${calendar.title} · ${calendar.source}`
          : calendar.title,
      color: calendarColor(calendar),
      hint: calendar.source ? `Calendar from ${calendar.source}` : 'Calendar',
    })),
  ];
}

// Hides what is shown, shows what is hidden.
export function toggleFilter(hidden: string[], key: string): string[] {
  return hidden.includes(key) ? hidden.filter(each => each !== key) : [...hidden, key];
}

// Shows this one alone; again on the one that is shown alone, everything comes back.
export function onlyFilter(hidden: string[], key: string, filters: OverviewFilter[]): string[] {
  const others = filters.map(filter => filter.key).filter(each => each !== key);
  const alone = !hidden.includes(key) && others.every(each => hidden.includes(each));
  return alone ? [] : others;
}

// The saved choice, without switches that no longer exist (a calendar that was removed).
// While the Mac's calendars are not known yet, their keys are kept, and so is the choice for
// the birthdays.
export function knownHidden(hidden: string[], filters: OverviewFilter[], calendarsKnown: boolean) {
  const keys = new Set(filters.map(filter => filter.key));
  return hidden.filter(
    key =>
      keys.has(key) ||
      // The own entries may not have arrived yet.
      key.startsWith(FILTER_LIFE) ||
      (!calendarsKnown && (key.startsWith('calendar:') || key === FILTER_BIRTHDAYS))
  );
}

// A calendar of birthdays used to have a switch of its own: hidden then, the birthdays stay
// hidden now.
export function carryBirthdaysHidden(hidden: string[], calendars: CalendarInfo[]): string[] {
  const old = calendars.filter(isBirthdayCalendar).map(calendar => calendarFilter(calendar.id));
  return !hidden.includes(FILTER_BIRTHDAYS) && old.some(key => hidden.includes(key))
    ? [...hidden, FILTER_BIRTHDAYS]
    : hidden;
}

const range = (start: number, end: number) => `${minutesToTime(start)}–${minutesToTime(end)}`;

// What lasts all day first, in the order of the colours (deadlines first, birthdays last),
// then by time; a todo that is only due that day comes last.
function byTime(a: OverviewItem, b: OverviewItem): number {
  const place = (item: OverviewItem) => (!item.allDay ? 1 : item.kind === 'todo' ? 2 : 0);
  if (place(a) !== place(b)) return place(a) - place(b);
  return (
    (place(a) === 0 ? colorRank(a) - colorRank(b) : 0) ||
    a.startMinute - b.startMinute ||
    a.endMinute - b.endMinute ||
    a.title.localeCompare(b.title)
  );
}

// Everything on each of `dates`, by date.
export function overviewDays(
  dates: string[],
  sources: OverviewSources
): Record<string, OverviewDay> {
  const hidden = new Set(sources.hidden);
  const daysOff = !hidden.has(FILTER_DAYS_OFF);
  const days: Record<string, OverviewDay> = {};
  dates.forEach(date => {
    days[date] = {
      date,
      items: [],
      feiertag: (daysOff && feiertage(Number(date.slice(0, 4)))[date]) || '',
      holiday: daysOff && sources.holidays.has(date),
    };
  });

  // The owner's own entries, on each of their days.
  sources.events.forEach(event => {
    if (hidden.has(lifeFilter(event))) return;
    // A birthday comes back every year, on its day.
    const birthday = isBirthdayEvent(event);
    const spanDays = birthday ? 1 : day(event.to).diff(day(event.from), 'days') + 1;
    dates.forEach(date => {
      if (birthday ? !isBirthdayOn(event, date) : date < event.from || date > event.to) return;
      days[date].items.push({
        key: `life:${event.id}@${date}`,
        kind: 'life',
        title: event.title,
        color: lifeEventColor(event),
        allDay: true,
        startMinute: -1,
        endMinute: -1,
        time:
          spanDays === 1
            ? 'All day'
            : `Day ${day(date).diff(day(event.from), 'days') + 1} of ${spanDays}`,
        source: lifeEventMeaning(event),
        location: '',
        repeating: false,
        birthday,
        ref: event.id,
        filter: lifeFilter(event),
        spanDays,
        done: false,
        photoId: event.photoId,
      });
    });
  });

  // The dates of the university year: to know, or to be done by then. Read only, behind the
  // switches the own entries of these kinds have.
  (sources.university || []).forEach(({ date, title, kind }) => {
    const filter = `${FILTER_LIFE}:${kind}`;
    if (!days[date] || hidden.has(filter)) return;
    days[date].items.push({
      key: `university:${title}@${date}`,
      kind: 'calendar',
      title,
      color: EVENT_COLORS.find(each => each.meaning === kind)?.value || '#3f51b5',
      allDay: true,
      startMinute: -1,
      endMinute: -1,
      time: kind,
      source: 'University',
      location: '',
      repeating: false,
      birthday: false,
      ref: `university:${title}@${date}`,
      filter,
      spanDays: 1,
      done: false,
      photoId: '',
    });
  });

  const projects = new Map(sources.projects.map(project => [project.id, project]));

  // The Mac's calendars, as far as they are imported. A birthday is shown as one, whatever
  // calendar it is in.
  const calendars = new Map(sources.calendars.map(calendar => [calendar.id, calendar]));
  const birthdays = birthdayItems(sources.entries, sources.calendars);
  const isBirthday = (entry: CalendarEntry) => birthdays.has(calendarItemId(entry));
  const imports = new Map(
    sources.calendars.map(each => [each.id, calendarImport(each, sources.imports)])
  );
  const firstDate = dates[0] || '';
  const afterLast = dates.length
    ? day(dates[dates.length - 1])
        .add(1, 'day')
        .format(DATE)
    : '';
  const entries = sources.entries.filter(entry => {
    // All of the Mac's entries are here: those of other days are set aside first.
    if (entry.allDay && (entry.start >= afterLast || entry.end <= firstDate)) return false;
    const taken = imports.get(entry.calendarId) || 'all';
    if (taken === 'none') return false;
    if (isBirthday(entry)) return !hidden.has(FILTER_BIRTHDAYS);
    return taken === 'all' && !hidden.has(calendarFilter(entry.calendarId));
  });
  const calendarItem = (entry: CalendarEntry, date: string, start: number, end: number) => {
    const calendar = calendars.get(entry.calendarId);
    const birthday = isBirthday(entry);
    // One person's birthday once, also when an own entry or two calendars have it.
    const twice = (item: OverviewItem) => item.birthday && samePerson(item.title, entry.title);
    if (birthday && days[date].items.some(twice)) return;
    const allDay = start < 0;
    days[date].items.push({
      ref: entry.id,
      filter: birthday ? FILTER_BIRTHDAYS : calendarFilter(entry.calendarId),
      spanDays: entry.allDay ? Math.max(1, day(entry.end).diff(day(entry.start), 'days')) : 1,
      done: false,
      photoId: '',
      key: `calendar:${entry.id}@${date}`,
      kind: 'calendar',
      title: entry.title || (birthday ? 'Birthday' : 'Busy'),
      color: birthday ? BIRTHDAY_COLOR : calendar ? calendarColor(calendar) : '#64748b',
      allDay,
      startMinute: start,
      endMinute: end,
      time: allDay ? 'All day' : range(start, end),
      source: birthday ? 'Birthday' : calendar ? calendar.title : '',
      location: entry.location,
      repeating: false,
      birthday,
    });
  };
  timedCalendarOccurrences(entries, dates).forEach(occurrence =>
    calendarItem(occurrence.entry, occurrence.date, occurrence.startMinute, occurrence.endMinute)
  );
  const allDay = entries.filter(entry => entry.allDay);
  if (allDay.length > 0) {
    dates.forEach(date =>
      allDayEntriesOn(allDay, date).forEach(entry => calendarItem(entry, date, -1, -1))
    );
  }

  // Todos. Up to today: on the day they were finished. From today on: on the day they are
  // due, if they are still open and do not repeat (a repeating one is routine, not a plan).
  const offset = timeToMinutes(sources.startOfDay) || 0;
  (hidden.has(FILTER_TODOS) ? [] : sources.todos).forEach(todo => {
    const project = projects.get(todo.projectId);
    const item = {
      kind: 'todo' as const,
      title: todo.title,
      color: project ? project.color : INBOX_PROJECT_COLOR,
      source: project ? project.name : '',
      location: '',
      repeating: todo.repeats,
      birthday: false,
      ref: todo.id,
      filter: FILTER_TODOS,
      spanDays: 1,
      photoId: '',
    };
    const finished = todo.doneAt ? moment(todo.doneAt) : null;
    if (finished && finished.isValid()) {
      const date = finished.clone().subtract(offset, 'minutes').format(DATE);
      const minute = finished.hours() * 60 + finished.minutes();
      if (days[date] && date <= sources.todayKey) {
        days[date].items.push({
          ...item,
          key: `done:${todo.id}`,
          allDay: false,
          startMinute: minute,
          endMinute: minute,
          time: `Done ${finished.format('HH:mm')}`,
          done: true,
        });
      }
    }
    const target = days[todo.dueDate];
    if (!target || todo.completed || todo.repeats || todo.dueDate < sources.todayKey) return;
    const minute = timeToMinutes(todo.dueTime);
    const timed = Number.isFinite(minute);
    target.items.push({
      ...item,
      key: `todo:${todo.id}`,
      allDay: !timed,
      startMinute: timed ? minute : -1,
      endMinute: timed ? minute : -1,
      time: timed ? `Due ${todo.dueTime}` : 'Due',
      done: false,
    });
  });

  dates.forEach(date => days[date].items.sort(byTime));
  return days;
}

// What a day's todos are called together: done on a day gone by, due on a day to come.
export function todosLabel(items: OverviewItem[]): string {
  const todos = items.filter(item => item.kind === 'todo');
  if (todos.length > 0 && todos.every(item => item.done)) return 'Todos done';
  return todos.some(item => item.done) ? 'Todos' : 'Todos due';
}

/* Planning the year: what a day stands for, and the dates of a month worth knowing */

const isAllDayEntry = (item: OverviewItem) =>
  item.kind === 'life' || (item.kind === 'calendar' && item.allDay);

// A holiday, or a Feiertag on a workday (one on a weekend changes nothing).
export const isDayOff = (of: OverviewDay) =>
  of.holiday || (Boolean(of.feiertag) && day(of.date).isoWeekday() <= 5);

// What gives a day its colour in the year: the first by COLOR_ORDER. null for a day without
// all-day entries, and for a day off with only birthdays, which keeps the colour of a day off.
export function dayEvent(of: OverviewDay | undefined): OverviewItem | null {
  const [first] = (of ? of.items : []).filter(isAllDayEntry).sort(byColor);
  if (!of || !first) return null;
  return first.birthday && isDayOff(of) ? null : first;
}

export interface KeyDate {
  key: string;
  // Its first and last day within the month.
  from: string;
  to: string;
  title: string;
  // life: an own entry. event: one of the Mac's calendars.
  kind: 'life' | 'event' | 'holiday' | 'feiertag';
  // An entry's colour; days off have their own (see the page's styles).
  color: string;
  // An own entry's photo, '' otherwise.
  photoId: string;
  // A deadline: the last to be left out.
  deadline?: boolean;
}

// An own entry drawn as one band across the days it has in a row of days (a week). A deadline
// of the university has one too.
export interface LifeBand {
  key: string;
  // The entry's id.
  ref: string;
  // One of the owner's entries, which can be opened.
  own: boolean;
  title: string;
  color: string;
  photoId: string;
  // The places of its first and last day in the row (from 0), both included.
  from: number;
  to: number;
}

// The bands of a row of days. A day has one band: where entries overlap, the first by byBand
// (the others stay in the day's list).
export function lifeBands(dates: string[], days: Record<string, OverviewDay>): LifeBand[] {
  const bands: LifeBand[] = [];
  dates.forEach((date, index) => {
    // A birthday is a line on its day; it is a band only for its photo.
    const [first] = (days[date] ? days[date].items : [])
      .filter(
        item => isDeadline(item) || (item.kind === 'life' && (!item.birthday || item.photoId))
      )
      .sort(byBand);
    if (!first) return;
    const last = bands[bands.length - 1];
    if (last && last.ref === first.ref && last.to === index - 1) last.to = index;
    else {
      bands.push({
        key: `${first.ref}@${date}`,
        ref: first.ref,
        own: first.kind === 'life',
        title: first.title,
        color: first.color,
        photoId: first.photoId,
        from: index,
        to: index,
      });
    }
  });
  return bands;
}

const sameName = (a: string, b: string) =>
  Boolean(a) && a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();

// The dates of the month `first` starts: each own entry and each all-day calendar entry once,
// however long it lasts; Feiertage on workdays; and holidays, days in a row as one (a weekend or Feiertag
// between them does not split them).
export function monthKeyDates(first: string, days: Record<string, OverviewDay>): KeyDate[] {
  const start = day(first).startOf('month');
  const dates = datesFrom(start.format(DATE), start.daysInMonth());
  const events = new Map<string, KeyDate>();
  const others: KeyDate[] = [];
  let holiday: KeyDate | null = null;
  let holidayDays = 0;
  const closeHoliday = () => {
    if (!holiday) return;
    holiday.title = holidayDays === 1 ? 'Holiday' : `Holiday (${holidayDays} days)`;
    others.push(holiday);
    holiday = null;
    holidayDays = 0;
  };
  dates.forEach(date => {
    const each = days[date];
    if (!each) return;
    const weekend = day(date).isoWeekday() >= 6;
    each.items.forEach(item => {
      if (!isAllDayEntry(item)) return;
      // A calendar of public holidays names the Feiertag again: once is enough. (On a
      // weekend the Feiertag is not listed itself, so the entry stays.)
      if (item.spanDays === 1 && !weekend && sameName(item.title, each.feiertag)) return;
      const known = events.get(item.ref);
      if (known) known.to = date;
      else {
        events.set(item.ref, {
          key: `${item.kind}:${item.ref}`,
          from: date,
          to: date,
          title: item.title,
          kind: item.kind === 'life' && !item.birthday ? 'life' : 'event',
          color: item.color,
          photoId: item.photoId,
          ...(isDeadline(item) ? { deadline: true } : null),
        });
      }
    });
    if (each.feiertag && !weekend) {
      others.push({
        key: `feiertag:${date}`,
        from: date,
        to: date,
        title: each.feiertag,
        kind: 'feiertag',
        color: '',
        photoId: '',
      });
    }
    // A day off that is part of an own entry is named by that entry.
    const named = each.items.some(item => item.kind === 'life' && !item.birthday);
    if (each.holiday && !named) {
      if (holiday) holiday.to = date;
      else {
        holiday = {
          key: `holiday:${date}`,
          from: date,
          to: date,
          title: '',
          kind: 'holiday',
          color: '',
          photoId: '',
        };
      }
      holidayDays += 1;
    } else if (named || (!weekend && !each.feiertag)) {
      closeHoliday();
    }
  });
  closeHoliday();
  return [...events.values(), ...others].sort(
    (a, b) =>
      a.from.localeCompare(b.from) || b.to.localeCompare(a.to) || a.title.localeCompare(b.title)
  );
}

// The dates a month names when it has more than there is room for: deadlines first, then own
// entries and holidays, then what lasts longest (a trip), then Feiertage, then single days.
// They are named in the order of the calendar; `more` is how many were left out.
export function pickKeyDates(dates: KeyDate[], room: number): { shown: KeyDate[]; more: number } {
  if (dates.length <= room) return { shown: dates, more: 0 };
  const lasts = (date: KeyDate) => day(date.to).diff(day(date.from), 'days') + 1;
  const rank = (date: KeyDate) =>
    date.deadline
      ? 0
      : date.kind === 'life' || date.kind === 'holiday'
      ? 1
      : lasts(date) > 1
      ? 2
      : date.kind === 'feiertag'
      ? 3
      : 4;
  const picked = new Set(
    dates
      .map((date, index) => ({ date, index }))
      .sort(
        (a, b) => rank(a.date) - rank(b.date) || lasts(b.date) - lasts(a.date) || a.index - b.index
      )
      .slice(0, Math.max(0, room))
      .map(each => each.date.key)
  );
  return { shown: dates.filter(date => picked.has(date.key)), more: dates.length - picked.size };
}

// "3–14", "25": the days of a key date.
export function keyDateDays(date: Pick<KeyDate, 'from' | 'to'>): string {
  const from = Number(date.from.slice(8));
  const to = Number(date.to.slice(8));
  return from === to ? String(from) : `${from}–${to}`;
}

/* The numbers above the calendar, and the shading of the year */

export interface OverviewStats {
  // Own entries (each once, however long), birthdays, and the other entries of the Mac's
  // calendars.
  own: number;
  birthdays: number;
  events: number;
  // Todos due, and todos done.
  todos: number;
  done: number;
  // Feiertage on weekdays, and holidays: also the workdays of an own Holiday entry.
  daysOff: number;
}

export function overviewStats(days: OverviewDay[]): OverviewStats {
  const stats: OverviewStats = {
    own: 0,
    birthdays: 0,
    events: 0,
    todos: 0,
    done: 0,
    daysOff: 0,
  };
  const todos = new Set<string>();
  const own = new Set<string>();
  days.forEach(each => {
    each.items.forEach(item => {
      if (item.birthday) stats.birthdays += 1;
      else if (item.kind === 'life') own.add(item.ref);
      else if (item.kind === 'calendar') stats.events += 1;
      else if (item.done) stats.done += 1;
      else todos.add(item.key);
    });
    const weekday = day(each.date).isoWeekday() <= 5;
    const away = each.items.some(item => item.filter === `${FILTER_LIFE}:Holiday`);
    if (each.holiday || (weekday && (each.feiertag || away))) stats.daysOff += 1;
  });
  stats.todos = todos.size;
  stats.own = own.size;
  return stats;
}

// How full a day is, from 0 (nothing) to 4 (seven hours and more).
export function heatLevel(minutes: number): number {
  if (!(minutes > 0)) return 0;
  if (minutes < 120) return 1;
  if (minutes < 240) return 2;
  return minutes < 420 ? 3 : 4;
}

// "45m", "2h", "2h 30m".
export function durationLabel(minutes: number): string {
  const rounded = Math.max(0, Math.round(minutes));
  const hours = Math.floor(rounded / 60);
  const rest = rounded % 60;
  if (hours === 0) return `${rest}m`;
  return rest === 0 ? `${hours}h` : `${hours}h ${rest}m`;
}

/* Hours worked, as the Hours page counts them */

interface TrackedDay {
  workDuration: number;
}

interface ManualEntry {
  date: string;
  startTime: string;
  minutes: number;
}

// The daily meeting hour, on every workday up to today (see util/workDay).
const MEETING_MINUTES = 60;

// Minutes of work per day: tracked, entered by hand, and the meeting hour. Only days with
// something tracked or entered are in the answer, so days before recording stay empty.
export function workedMinutes(options: {
  dates: string[];
  tracked: Record<string, TrackedDay>;
  manual: ManualEntry[];
  todayKey: string;
  startOfDay: string;
  isFreeDay: (date: string) => boolean;
}): Record<string, number> {
  const { dates, tracked, todayKey, startOfDay, isFreeDay } = options;
  const byHand: Record<string, number> = {};
  options.manual.forEach(entry => {
    // Work entered for the small hours belongs to the day before, as on the Hours page.
    const early = Boolean(entry.startTime) && entry.startTime < startOfDay;
    const date = early ? day(entry.date).subtract(1, 'day').format(DATE) : entry.date;
    byHand[date] = (byHand[date] || 0) + entry.minutes;
  });
  const worked: Record<string, number> = {};
  dates.forEach(date => {
    if (date > todayKey || (!tracked[date] && !byHand[date])) return;
    const trackedMinutes = Math.max(0, tracked[date]?.workDuration || 0) / 60;
    const meeting = isFreeDay(date) ? 0 : MEETING_MINUTES;
    worked[date] = trackedMinutes + (byHand[date] || 0) + meeting;
  });
  return worked;
}
