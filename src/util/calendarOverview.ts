// The Calendar page: a year, a month or a week at a glance. What is on a day comes from the
// time blocks, the Mac's calendars, todos with a due date, Feiertage and holidays. The page
// only reads them. Pure functions, so the rules can be tested on their own.
import moment from 'moment';
import {
  endTimeToMinutes,
  isRepeating,
  isValidDate,
  minutesToTime,
  occursOn,
  REPEAT_RULES,
  TimeBlock,
  timeToMinutes,
} from '~/util/calendarBlocks';
import {
  allDayEntriesOn,
  CalendarEntry,
  CalendarInfo,
  timedCalendarOccurrences,
} from '~/util/calendarEntries';
import { feiertage } from '~/util/timeOff';
import { blockProjectId, PlannableTodo } from '~/util/todoPlanning';
import { INBOX_PROJECT_COLOR, TodoProject } from '~/util/todoProjects';

export type OverviewMode = 'year' | 'month' | 'week';
export const OVERVIEW_MODES: OverviewMode[] = ['year', 'month', 'week'];

const DATE = 'YYYY-MM-DD';
// What Time Blocking's project filter calls blocks without a project.
export const INBOX_KEY = 'inbox';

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

/* What is on a day */

// The stored time blocks that can be shown. This page never saves them, so a block it cannot
// read is left out, not repaired (Time Blocking does that).
export function readableBlocks(value: unknown): TimeBlock[] {
  return (Array.isArray(value) ? value : [])
    .filter(
      block =>
        block &&
        typeof block.id === 'string' &&
        isValidDate(block.date) &&
        Number.isFinite(timeToMinutes(block.start)) &&
        endTimeToMinutes(block.end) > timeToMinutes(block.start)
    )
    .map(block => ({
      ...block,
      title: typeof block.title === 'string' ? block.title : '',
      repeat: REPEAT_RULES.includes(block.repeat) ? block.repeat : 'none',
      repeatDays: Array.isArray(block.repeatDays) ? block.repeatDays : [],
      repeatUntil: isValidDate(block.repeatUntil) ? block.repeatUntil : '',
      skipDates: Array.isArray(block.skipDates) ? block.skipDates : [],
    }));
}

export type OverviewItemKind = 'block' | 'calendar' | 'todo';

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
  // The project or calendar it belongs to, and the place.
  source: string;
  location: string;
  repeating: boolean;
}

export interface OverviewDay {
  date: string;
  // All day first, then by start time.
  items: OverviewItem[];
  // Time blocked on this day, in minutes.
  plannedMinutes: number;
  feiertag: string;
  holiday: boolean;
}

export interface OverviewSources {
  blocks: TimeBlock[];
  todos: PlannableTodo[];
  projects: TodoProject[];
  entries: CalendarEntry[];
  calendars: CalendarInfo[];
  // Hidden in Time Blocking, so hidden here: project ids (and INBOX_KEY), calendar ids.
  hiddenProjects: string[];
  hiddenCalendars: string[];
  // The days off (see util/timeOff).
  holidays: Set<string>;
}

const range = (start: number, end: number) => `${minutesToTime(start)}–${minutesToTime(end)}`;

function byTime(a: OverviewItem, b: OverviewItem): number {
  if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
  return (
    a.startMinute - b.startMinute || a.endMinute - b.endMinute || a.title.localeCompare(b.title)
  );
}

// Everything on each of `dates`, by date.
export function overviewDays(
  dates: string[],
  sources: OverviewSources
): Record<string, OverviewDay> {
  const days: Record<string, OverviewDay> = {};
  dates.forEach(date => {
    days[date] = {
      date,
      items: [],
      plannedMinutes: 0,
      feiertag: feiertage(Number(date.slice(0, 4)))[date] || '',
      holiday: sources.holidays.has(date),
    };
  });

  const projects = new Map(sources.projects.map(project => [project.id, project]));
  const projectIds = new Set(projects.keys());
  const todosById: Record<string, PlannableTodo> = {};
  sources.todos.forEach(todo => {
    todosById[todo.id] = todo;
  });
  const hiddenProjects = new Set(sources.hiddenProjects);

  // Blocks: one that does not repeat is on its own day; a series is asked day by day.
  sources.blocks.forEach(block => {
    const project = projects.get(blockProjectId(block, todosById, projectIds));
    if (hiddenProjects.has(project ? project.id : INBOX_KEY)) return;
    const startMinute = timeToMinutes(block.start);
    const endMinute = endTimeToMinutes(block.end);
    (isRepeating(block) ? dates : [block.date]).forEach(date => {
      const target = days[date];
      if (!target || !occursOn(block, date)) return;
      target.plannedMinutes += Math.max(0, endMinute - startMinute);
      target.items.push({
        key: `block:${block.id}@${date}`,
        kind: 'block',
        title: block.title || 'Block',
        color: project ? project.color : INBOX_PROJECT_COLOR,
        allDay: false,
        startMinute,
        endMinute,
        time: range(startMinute, endMinute),
        source: project ? project.name : '',
        location: '',
        repeating: isRepeating(block),
      });
    });
  });

  // The Mac's calendars.
  const calendars = new Map(sources.calendars.map(calendar => [calendar.id, calendar]));
  const hiddenCalendars = new Set(sources.hiddenCalendars);
  const entries = sources.entries.filter(entry => !hiddenCalendars.has(entry.calendarId));
  const calendarItem = (entry: CalendarEntry, date: string, start: number, end: number) => {
    const calendar = calendars.get(entry.calendarId);
    const allDay = start < 0;
    days[date].items.push({
      key: `calendar:${entry.id}@${date}`,
      kind: 'calendar',
      title: entry.title || 'Busy',
      color: calendar ? calendar.color : '#64748b',
      allDay,
      startMinute: start,
      endMinute: end,
      time: allDay ? 'All day' : range(start, end),
      source: calendar ? calendar.title : '',
      location: entry.location,
      repeating: false,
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

  // Open todos, on the day they are due.
  sources.todos.forEach(todo => {
    const target = days[todo.dueDate];
    if (!target || todo.completed) return;
    const project = projects.get(todo.projectId);
    if (hiddenProjects.has(project ? project.id : INBOX_KEY)) return;
    const minute = timeToMinutes(todo.dueTime);
    const timed = Number.isFinite(minute);
    target.items.push({
      key: `todo:${todo.id}`,
      kind: 'todo',
      title: todo.title,
      color: project ? project.color : INBOX_PROJECT_COLOR,
      allDay: !timed,
      startMinute: timed ? minute : -1,
      endMinute: timed ? minute : -1,
      time: timed ? `Due ${todo.dueTime}` : 'Due',
      source: project ? project.name : '',
      location: '',
      repeating: false,
    });
  });

  dates.forEach(date => days[date].items.sort(byTime));
  return days;
}

/* The numbers above the calendar, and the shading of the year */

export interface OverviewStats {
  plannedMinutes: number;
  blocks: number;
  events: number;
  todos: number;
  // Feiertage on weekdays, and holidays.
  daysOff: number;
}

export function overviewStats(days: OverviewDay[]): OverviewStats {
  const stats: OverviewStats = { plannedMinutes: 0, blocks: 0, events: 0, todos: 0, daysOff: 0 };
  const todos = new Set<string>();
  days.forEach(each => {
    stats.plannedMinutes += each.plannedMinutes;
    each.items.forEach(item => {
      if (item.kind === 'block') stats.blocks += 1;
      else if (item.kind === 'calendar') stats.events += 1;
      else todos.add(item.key);
    });
    const weekday = day(each.date).isoWeekday() <= 5;
    if (each.holiday || (each.feiertag && weekday)) stats.daysOff += 1;
  });
  stats.todos = todos.size;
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
