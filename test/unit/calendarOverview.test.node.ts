import moment from 'moment';
import type { TimeBlock } from '../../src/util/calendarBlocks';
import type { CalendarEntry } from '../../src/util/calendarEntries';
import {
  durationLabel,
  heatLevel,
  INBOX_KEY,
  monthWeeks,
  overviewDates,
  overviewDays,
  OverviewSources,
  overviewStats,
  overviewTitle,
  rangeHolds,
  readableBlocks,
  shiftAnchor,
  weekLabel,
  weekNumbersLabel,
  weekStart,
  workedMinutes,
  yearMonths,
} from '../../src/util/calendarOverview';
import type { PlannableTodo } from '../../src/util/todoPlanning';

const block = (id: string, date: string, start: string, end: string, extra = {}): TimeBlock => ({
  id,
  title: id,
  type: 'work',
  date,
  start,
  end,
  notes: '',
  repeat: 'none',
  repeatDays: [],
  repeatUntil: '',
  skipDates: [],
  createdAt: '',
  updatedAt: '',
  ...extra,
});
const todo = (id: string, dueDate: string, extra = {}): PlannableTodo => ({
  id,
  title: id,
  projectId: '',
  area: 'work',
  dueDate,
  dueTime: '',
  completed: false,
  ...extra,
});
const at = (date: string, time: string) => moment(`${date} ${time}`, 'YYYY-MM-DD HH:mm').format();
const entry = (id: string, start: string, end: string, extra = {}): CalendarEntry => ({
  id,
  calendarId: 'home',
  title: id,
  location: '',
  start,
  end,
  allDay: false,
  busy: true,
  ...extra,
});
const sources = (extra: Partial<OverviewSources> = {}): OverviewSources => ({
  blocks: [],
  todos: [],
  projects: [
    { id: 'thesis', name: 'Thesis', color: '#3b82f6', createdAt: '', updatedAt: '' },
    { id: 'home', name: 'Home', color: '#ec4899', createdAt: '', updatedAt: '' },
  ],
  entries: [],
  calendars: [{ id: 'home', title: 'Home', color: '#22c55e', source: 'iCloud' }],
  hiddenProjects: [],
  hiddenCalendars: [],
  holidays: new Set(),
  ...extra,
});
const titles = (items: { title: string }[]) => items.map(item => item.title);

describe('the days a view shows', () => {
  test('a week runs from Monday to Sunday, also over New Year', () => {
    expect(weekStart('2026-12-31')).toBe('2026-12-28');
    const week = overviewDates('week', '2027-01-01');
    expect(week).toHaveLength(7);
    expect([week[0], week[6]]).toEqual(['2026-12-28', '2027-01-03']);
  });

  test('a month is shown in whole weeks, with the days of its neighbours', () => {
    const december = monthWeeks('2026-12-25');
    expect(december.map(week => week.week)).toEqual([49, 50, 51, 52, 53]);
    expect(december[0].days[0]).toEqual({ date: '2026-11-30', inMonth: false });
    expect(december[4].days.map(day => day.inMonth)).toEqual([
      true,
      true,
      true,
      true,
      false,
      false,
      false,
    ]);
    // The same week opens January: 2026 has 53 weeks.
    const january = monthWeeks('2027-01-10');
    expect(january[0]).toMatchObject({ week: 53, start: '2026-12-28' });
    expect(january.map(week => week.week)).toEqual([53, 1, 2, 3, 4]);
    expect(overviewDates('month', '2026-12-25')).toHaveLength(35);
    // A February that starts on a Monday fits in four weeks; some months need six.
    expect(monthWeeks('2027-02-01')).toHaveLength(4);
    expect(monthWeeks('2026-08-01')).toHaveLength(6);
  });

  test('a year is every day of it', () => {
    expect(overviewDates('year', '2026-12-25')).toHaveLength(365);
    const leap = overviewDates('year', '2028-06-01');
    expect([leap[0], leap[365]]).toEqual(['2028-01-01', '2028-12-31']);
    expect(yearMonths('2026-12-25').slice(0, 2)).toEqual(['2026-01-01', '2026-02-01']);
  });

  test('moving on keeps the day where it can', () => {
    expect(shiftAnchor('week', '2026-12-25', 1)).toBe('2027-01-01');
    expect(shiftAnchor('month', '2027-01-31', 1)).toBe('2027-02-28');
    expect(shiftAnchor('year', '2026-12-25', -1)).toBe('2025-12-25');
  });

  test('knows whether a day is in view', () => {
    expect(rangeHolds('week', '2026-12-28', '2027-01-02')).toBe(true);
    expect(rangeHolds('week', '2026-12-28', '2027-01-04')).toBe(false);
    expect(rangeHolds('month', '2026-12-28', '2027-01-02')).toBe(false);
    expect(rangeHolds('year', '2026-01-01', '2026-12-31')).toBe(true);
  });

  test('titles name the range', () => {
    expect(overviewTitle('year', '2026-12-25')).toBe('2026');
    expect(overviewTitle('month', '2026-12-25')).toBe('December 2026');
    expect(overviewTitle('week', '2026-12-25')).toBe('Dec 21 – 27, 2026');
    expect(overviewTitle('week', '2026-11-30')).toBe('Nov 30 – Dec 6, 2026');
    expect(overviewTitle('week', '2026-12-31')).toBe('Dec 28, 2026 – Jan 3, 2027');
    expect(weekLabel('2026-12-31')).toBe('Week 53');
    const weeksOf = (date: string) => weekNumbersLabel(monthWeeks(date).map(week => week.week));
    expect(weeksOf('2026-12-25')).toBe('Weeks 49–53');
    expect(weeksOf('2027-01-10')).toBe('Weeks 53, 1–4');
    // December 2025 ends in the first week of 2026.
    expect(weeksOf('2025-12-01')).toBe('Weeks 49–52, 1');
  });
});

describe('what is on a day', () => {
  const week = overviewDates('week', '2026-12-21');

  test('blocks, calendar entries and due todos, in the order of the day', () => {
    const days = overviewDays(
      week,
      sources({
        blocks: [
          block('Write', '2026-12-22', '10:00', '12:30', { projectId: 'thesis' }),
          block('Run', '2026-12-22', '07:00', '08:00'),
        ],
        todos: [
          todo('Send draft', '2026-12-22', { dueTime: '09:00', projectId: 'thesis' }),
          todo('Buy gifts', '2026-12-22'),
          todo('Done already', '2026-12-22', { completed: true }),
          todo('No date', ''),
        ],
        entries: [
          entry('Dentist', at('2026-12-22', '08:30'), at('2026-12-22', '09:00'), {
            location: 'Würzburg',
          }),
          entry('Visit', '2026-12-22', '2026-12-24', { allDay: true }),
        ],
      })
    );
    const tuesday = days['2026-12-22'];
    expect(titles(tuesday.items)).toEqual([
      'Buy gifts',
      'Visit',
      'Run',
      'Dentist',
      'Send draft',
      'Write',
    ]);
    expect(tuesday.plannedMinutes).toBe(210);
    expect(tuesday.items.find(item => item.title === 'Write')).toMatchObject({
      kind: 'block',
      color: '#3b82f6',
      source: 'Thesis',
      time: '10:00–12:30',
    });
    expect(tuesday.items.find(item => item.title === 'Dentist')).toMatchObject({
      kind: 'calendar',
      color: '#22c55e',
      source: 'Home',
      location: 'Würzburg',
      time: '08:30–09:00',
    });
    expect(tuesday.items.find(item => item.title === 'Send draft')).toMatchObject({
      kind: 'todo',
      time: 'Due 09:00',
      allDay: false,
    });
    // The visit is on both of its days, and on no other.
    expect(titles(days['2026-12-23'].items)).toEqual(['Visit']);
    expect(days['2026-12-24'].items).toEqual([]);
  });

  test('stored blocks that cannot be read are left out', () => {
    const stored = [
      block('fine', '2026-12-22', '10:00', '11:00'),
      { ...block('until midnight', '2026-12-22', '22:00', '24:00'), repeat: 'sometimes' },
      block('backwards', '2026-12-22', '11:00', '10:00'),
      block('no day', 'tomorrow', '10:00', '11:00'),
      { title: 'no id' },
      null,
    ];
    const blocks = readableBlocks(stored);
    expect(blocks.map(each => each.id)).toEqual(['fine', 'until midnight']);
    expect(blocks[1].repeat).toBe('none');
    expect(readableBlocks('nothing')).toEqual([]);
  });

  test('a series is on each of its days, but not on skipped ones', () => {
    const days = overviewDays(
      week,
      sources({
        blocks: [
          block('Standup', '2026-12-01', '09:00', '09:15', {
            repeat: 'weekdays',
            skipDates: ['2026-12-23'],
          }),
        ],
      })
    );
    const withStandup = week.filter(date => days[date].items.length > 0);
    expect(withStandup).toEqual(['2026-12-21', '2026-12-22', '2026-12-24', '2026-12-25']);
    expect(days['2026-12-21'].items[0].repeating).toBe(true);
  });

  test('what Time Blocking hides is hidden here too', () => {
    const hidden = overviewDays(
      week,
      sources({
        blocks: [
          block('Write', '2026-12-22', '10:00', '11:00', { projectId: 'thesis' }),
          block('Loose', '2026-12-22', '12:00', '13:00'),
        ],
        todos: [todo('Thesis todo', '2026-12-22', { projectId: 'thesis' })],
        entries: [entry('Dentist', at('2026-12-22', '08:30'), at('2026-12-22', '09:00'))],
        hiddenProjects: ['thesis', INBOX_KEY],
        hiddenCalendars: ['home'],
      })
    );
    expect(hidden['2026-12-22'].items).toEqual([]);
    expect(hidden['2026-12-22'].plannedMinutes).toBe(0);
  });

  test('Feiertage and holidays are marked', () => {
    const days = overviewDays(week, sources({ holidays: new Set(['2026-12-23']) }));
    expect(days['2026-12-25'].feiertag).toBe('1. Weihnachtstag');
    // Also on a weekend: 26 December 2026 is a Saturday.
    expect(days['2026-12-26'].feiertag).toBe('2. Weihnachtstag');
    expect(days['2026-12-23']).toMatchObject({ holiday: true, feiertag: '' });
    expect(overviewStats(Object.values(days)).daysOff).toBe(2);
  });

  test('the numbers above the calendar', () => {
    const days = overviewDays(
      week,
      sources({
        blocks: [block('Daily', '2026-12-21', '09:00', '10:00', { repeat: 'daily' })],
        todos: [todo('One', '2026-12-22'), todo('Two', '2026-12-27')],
        entries: [entry('Visit', '2026-12-22', '2026-12-24', { allDay: true })],
      })
    );
    expect(overviewStats(Object.values(days))).toMatchObject({
      plannedMinutes: 420,
      blocks: 7,
      events: 2,
      todos: 2,
    });
  });
});

describe('shading and labels', () => {
  test('fuller days are darker', () => {
    expect([0, 30, 120, 239, 240, 420, 900].map(heatLevel)).toEqual([0, 1, 2, 2, 3, 4, 4]);
    expect(heatLevel(Number.NaN)).toBe(0);
  });

  test('durations are short', () => {
    expect([45, 120, 150, 0].map(durationLabel)).toEqual(['45m', '2h', '2h 30m', '0m']);
  });
});

describe('hours worked', () => {
  const worked = (extra = {}) =>
    workedMinutes({
      dates: ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-26'],
      tracked: {
        '2026-12-21': { workDuration: 5 * 3600 },
        '2026-12-26': { workDuration: 1800 },
      },
      manual: [],
      todayKey: '2026-12-25',
      startOfDay: '04:00',
      isFreeDay: date => date === '2026-12-26',
      ...extra,
    });

  test('tracked work and the meeting hour, but only on days with something recorded', () => {
    expect(worked()).toEqual({ '2026-12-21': 360 });
  });

  test('work entered by hand counts, on the day it belongs to', () => {
    const manual = [
      { date: '2026-12-22', startTime: '14:00', minutes: 90 },
      // Before the day starts at 04:00: still Tuesday's work.
      { date: '2026-12-23', startTime: '01:30', minutes: 30 },
      { date: '2026-12-24', startTime: '', minutes: 45 },
    ];
    expect(worked({ manual })).toEqual({
      '2026-12-21': 360,
      '2026-12-22': 180,
      '2026-12-24': 105,
    });
  });

  test('free days get no meeting hour', () => {
    expect(worked({ todayKey: '2026-12-27' })['2026-12-26']).toBe(30);
  });
});
