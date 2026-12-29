import moment from 'moment';
import type { CalendarEntry } from '../../src/util/calendarEntries';
import {
  BIRTHDAY_COLOR,
  birthdayItems,
  colorRank,
  durationLabel,
  calendarFilter,
  calendarImport,
  CalendarImport,
  calendarTodos,
  carryBirthdaysHidden,
  dayEvent,
  FILTER_BIRTHDAYS,
  FILTER_DAYS_OFF,
  FILTER_LIFE,
  FILTER_TODOS,
  heatLevel,
  HOLIDAY_COLOR,
  keyDateDays,
  knownHidden,
  lifeBands,
  monthKeyDates,
  monthWeeks,
  onlyFilter,
  overviewDates,
  overviewDays,
  overviewFilters,
  OverviewSources,
  overviewStats,
  OverviewTodo,
  overviewTitle,
  periodLabel,
  pickKeyDates,
  rangeHolds,
  shiftAnchor,
  todosLabel,
  toggleFilter,
  weekLabel,
  weekNumbersLabel,
  weekStart,
  workedMinutes,
  yearMonths,
} from '../../src/util/calendarOverview';

const todo = (id: string, dueDate: string, extra = {}): OverviewTodo => ({
  id,
  title: id,
  projectId: '',
  dueDate,
  dueTime: '',
  completed: false,
  repeats: false,
  doneAt: '',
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
  events: [],
  todos: [],
  projects: [
    { id: 'thesis', name: 'Thesis', color: '#3b82f6', createdAt: '', updatedAt: '' },
    { id: 'home', name: 'Home', color: '#ec4899', createdAt: '', updatedAt: '' },
  ],
  entries: [],
  calendars: [{ id: 'home', title: 'Home', color: '#22c55e', source: 'iCloud' }],
  imports: {},
  hidden: [],
  holidays: new Set(),
  // The Monday of the week most tests look at: everything in it is still to come.
  todayKey: '2026-12-21',
  startOfDay: '04:00',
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
    // The button between the arrows names what is in view, always with its year.
    expect(periodLabel('year', '2027-03-05')).toBe('2027');
    expect(periodLabel('month', '2027-03-05')).toBe('Mar 2027');
    expect(periodLabel('week', '2027-03-05')).toBe('Week 9, 2027');
    expect(periodLabel('week', '2027-01-02')).toBe('Week 53, 2026');
    const weeksOf = (date: string) => weekNumbersLabel(monthWeeks(date).map(week => week.week));
    expect(weeksOf('2026-12-25')).toBe('Weeks 49–53');
    expect(weeksOf('2027-01-10')).toBe('Weeks 53, 1–4');
    // December 2025 ends in the first week of 2026.
    expect(weeksOf('2025-12-01')).toBe('Weeks 49–52, 1');
  });
});

describe('what is on a day', () => {
  const week = overviewDates('week', '2026-12-21');

  test('calendar entries and due todos, in the order of the day', () => {
    const days = overviewDays(
      week,
      sources({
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
    // All-day entries first, then by the clock; a todo that is only due comes last.
    expect(titles(tuesday.items)).toEqual(['Visit', 'Dentist', 'Send draft', 'Buy gifts']);
    expect(tuesday.items.find(item => item.title === 'Dentist')).toMatchObject({
      kind: 'calendar',
      color: '#22c55e',
      source: 'Home',
      location: 'Würzburg',
      time: '08:30–09:00',
    });
    expect(tuesday.items.find(item => item.title === 'Send draft')).toMatchObject({
      kind: 'todo',
      color: '#3b82f6',
      source: 'Thesis',
      time: 'Due 09:00',
      allDay: false,
    });
    // The visit is on both of its days, and on no other.
    expect(titles(days['2026-12-23'].items)).toEqual(['Visit']);
    expect(days['2026-12-24'].items).toEqual([]);
  });

  test('the filters hide a calendar, the birthdays, the todos or the days off', () => {
    const everything = {
      todos: [todo('Thesis todo', '2026-12-22', { projectId: 'thesis' })],
      entries: [
        entry('Dentist', at('2026-12-22', '08:30'), at('2026-12-22', '09:00')),
        entry('Anna', '2026-12-22', '2026-12-23', { allDay: true, calendarId: 'birthdays' }),
      ],
      calendars: [
        { id: 'home', title: 'Home', color: '#22c55e', source: 'iCloud' },
        { id: 'birthdays', title: 'Birthdays', color: '#8295af', source: 'Other' },
      ],
      holidays: new Set(['2026-12-22']),
    };
    const shown = (hidden: string[]) =>
      overviewDays(week, sources({ ...everything, hidden }))['2026-12-22'];
    expect(titles(shown([]).items)).toEqual(['Anna', 'Dentist', 'Thesis todo']);
    expect(titles(shown([FILTER_TODOS]).items)).toEqual(['Anna', 'Dentist']);
    // Not the birthdays: their own switch, not the switch of the calendar they are in.
    expect(titles(shown([FILTER_BIRTHDAYS]).items)).not.toContain('Anna');
    expect(titles(shown([calendarFilter('birthdays')]).items)).toContain('Anna');
    expect(titles(shown([calendarFilter('home')]).items)).not.toContain('Dentist');
    // Only the birthdays, and only the todos.
    const only = [FILTER_TODOS, FILTER_DAYS_OFF, calendarFilter('home')];
    expect(titles(shown(only).items)).toEqual(['Anna']);
    expect(
      titles(shown([FILTER_BIRTHDAYS, FILTER_DAYS_OFF, calendarFilter('home')]).items)
    ).toEqual(['Thesis todo']);
    expect(shown(only)).toMatchObject({ holiday: false });
    expect(shown([])).toMatchObject({ holiday: true });
    expect(overviewDays(week, sources({ hidden: [FILTER_DAYS_OFF] }))['2026-12-25'].feiertag).toBe(
      ''
    );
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
        todos: [todo('One', '2026-12-22'), todo('Two', '2026-12-27')],
        entries: [entry('Visit', '2026-12-22', '2026-12-24', { allDay: true })],
      })
    );
    expect(overviewStats(Object.values(days))).toMatchObject({ events: 2, todos: 2 });
  });
});

describe('days gone by show what was done, days to come what is due', () => {
  // Wednesday is today: Monday and Tuesday are over.
  const week = overviewDates('week', '2026-12-21');
  const local = (date: string, time: string) =>
    moment(`${date} ${time}`, 'YYYY-MM-DD HH:mm').toISOString();
  const days = overviewDays(
    week,
    sources({
      todayKey: '2026-12-23',
      todos: [
        todo('Sent the draft', '2026-12-22', {
          completed: true,
          doneAt: local('2026-12-21', '16:40'),
        }),
        // Finished after midnight, before the day starts at 04:00: still Monday's.
        todo('Late fix', '', { completed: true, doneAt: local('2026-12-22', '01:30') }),
        // Due on Monday and never done: not something that was done.
        todo('Overdue', '2026-12-21'),
        // A routine: its last time shows as done, its next time is not a plan.
        todo('Water plants', '2026-12-25', {
          repeats: true,
          doneAt: local('2026-12-22', '08:00'),
        }),
        todo('Done today', '2026-12-23', { completed: true, doneAt: local('2026-12-23', '10:15') }),
        todo('Due today', '2026-12-23'),
        todo('Book the train', '2026-12-26', { dueTime: '12:00' }),
      ],
      entries: [entry('Dentist', local('2026-12-21', '08:30'), local('2026-12-21', '09:00'))],
    })
  );
  const on = (date: string) => days[date].items.map(item => `${item.title} (${item.time})`);

  test('a day gone by: what was done, and no plans', () => {
    expect(on('2026-12-21')).toEqual([
      'Late fix (Done 01:30)',
      'Dentist (08:30–09:00)',
      'Sent the draft (Done 16:40)',
    ]);
    expect(on('2026-12-22')).toEqual(['Water plants (Done 08:00)']);
    expect(days['2026-12-21'].items.filter(item => item.done)).toHaveLength(2);
  });

  test('today: what is due, and what is done already', () => {
    expect(on('2026-12-23')).toEqual(['Done today (Done 10:15)', 'Due today (Due)']);
  });

  test('a day to come: dated todos, but no routines', () => {
    expect(on('2026-12-25')).toEqual([]);
    expect(on('2026-12-26')).toEqual(['Book the train (Due 12:00)']);
  });

  test("a day's todos have a name: done on a day gone by, due on one to come", () => {
    expect(todosLabel(days['2026-12-21'].items)).toBe('Todos done');
    expect(todosLabel(days['2026-12-23'].items)).toBe('Todos');
    expect(todosLabel(days['2026-12-26'].items)).toBe('Todos due');
  });

  test('the numbers tell done from due', () => {
    expect(overviewStats(Object.values(days))).toMatchObject({ done: 4, todos: 2 });
  });

  test('todos are read with when they were done and whether they repeat', () => {
    const [once, routine, reopened] = calendarTodos([
      {
        id: 'a',
        title: 'Once',
        dueDate: '2026-12-22',
        repeat: 'none',
        completed: true,
        completedAt: '2026-12-21T15:40:00.000Z',
        lastCompletedAt: '2026-12-21T15:40:00.000Z',
      },
      {
        id: 'b',
        title: 'Routine',
        dueDate: '2026-12-25',
        repeat: 'weekly',
        completed: false,
        completedAt: '',
        lastCompletedAt: '2026-12-18T07:00:00.000Z',
      },
      { id: 'c', title: 'Opened again', repeat: 'none', completed: false, lastCompletedAt: '' },
      { title: 'no id' },
    ]);
    expect(once).toMatchObject({ repeats: false, doneAt: '2026-12-21T15:40:00.000Z' });
    expect(routine).toMatchObject({ repeats: true, doneAt: '2026-12-18T07:00:00.000Z' });
    expect(reopened).toMatchObject({ repeats: false, doneAt: '', dueDate: '' });
    expect(calendarTodos('nothing')).toEqual([]);
  });
});

describe('own entries: a word, a colour, a photo', () => {
  const august = overviewDates('month', '2027-08-10');
  const days = overviewDays(
    august,
    sources({
      todayKey: '2026-12-27',
      events: [
        {
          id: 'garda',
          title: 'Lake Garda',
          // From before colours: it keeps the colour of the kind it had.
          kind: 'holiday',
          color: '',
          from: '2027-08-03',
          to: '2027-08-14',
          photoId: 'calendar-0b6f6e5e-2c1d-4a43-9c5b-0d7f5a1f2e3d',
          notes: '',
          createdAt: '',
          updatedAt: '',
        },
        {
          id: 'hike',
          title: 'Hike',
          kind: 'event',
          color: '#f6bf26',
          from: '2027-08-21',
          to: '2027-08-21',
          photoId: '',
          notes: '',
          createdAt: '',
          updatedAt: '',
        },
      ],
      entries: [
        entry('Anna', '2027-08-05', '2027-08-06', { allDay: true }),
        entry('Festival', '2027-08-19', '2027-08-23', { allDay: true }),
      ],
      todos: [todo('Pack', '2027-08-03')],
    })
  );

  test('are on each of their days, before everything else', () => {
    expect(titles(days['2027-08-05'].items)).toEqual(['Lake Garda', 'Anna']);
    expect(titles(days['2027-08-03'].items)).toEqual(['Lake Garda', 'Pack']);
    expect(days['2027-08-03'].items[0]).toMatchObject({
      kind: 'life',
      color: '#039be5',
      time: 'Day 1 of 12',
      spanDays: 12,
      photoId: 'calendar-0b6f6e5e-2c1d-4a43-9c5b-0d7f5a1f2e3d',
    });
    expect(days['2027-08-21'].items[0]).toMatchObject({
      title: 'Hike',
      time: 'All day',
      color: '#f6bf26',
    });
    expect(days['2027-08-15'].items).toEqual([]);
  });

  test('give the day its colour, before a longer entry of a calendar', () => {
    expect(dayEvent(days['2027-08-05'])).toMatchObject({ title: 'Lake Garda' });
    expect(dayEvent(days['2027-08-21'])).toMatchObject({ title: 'Hike' });
    expect(dayEvent(days['2027-08-20'])).toMatchObject({ title: 'Festival' });
  });

  test('are named first among the month’s dates, with their photo', () => {
    const dates = monthKeyDates('2027-08-01', days);
    expect(dates.map(date => `${keyDateDays(date)} ${date.title} [${date.kind}]`)).toEqual([
      '3–14 Lake Garda [life]',
      '5 Anna [event]',
      '19–22 Festival [event]',
      '21 Hike [life]',
    ]);
    expect(dates[0].photoId).toBe('calendar-0b6f6e5e-2c1d-4a43-9c5b-0d7f5a1f2e3d');
    expect(pickKeyDates(dates, 2).shown.map(date => date.title)).toEqual(['Lake Garda', 'Hike']);
  });

  test('are one band across their days in a week', () => {
    const week = (monday: string) => lifeBands(overviewDates('week', monday), days);
    expect(week('2027-08-02')).toEqual([
      {
        key: 'garda@2027-08-03',
        ref: 'garda',
        own: true,
        title: 'Lake Garda',
        color: '#039be5',
        photoId: 'calendar-0b6f6e5e-2c1d-4a43-9c5b-0d7f5a1f2e3d',
        from: 1,
        to: 6,
      },
    ]);
    expect(week('2027-08-09').map(band => [band.title, band.from, band.to])).toEqual([
      ['Lake Garda', 0, 5],
    ]);
    expect(week('2027-08-16').map(band => [band.title, band.from, band.to])).toEqual([
      ['Hike', 5, 5],
    ]);
    expect(week('2027-08-23')).toEqual([]);
  });

  test('name their days off themselves: the holiday is not listed a second time', () => {
    const off = overviewDays(
      august,
      sources({
        events: [
          {
            id: 'garda',
            title: 'Lake Garda',
            kind: 'holiday',
            color: '',
            from: '2027-08-03',
            to: '2027-08-06',
            photoId: '',
            notes: '',
            createdAt: '',
            updatedAt: '',
          },
        ],
        holidays: new Set([
          '2027-08-02',
          '2027-08-03',
          '2027-08-04',
          '2027-08-05',
          '2027-08-06',
          '2027-08-09',
        ]),
      })
    );
    expect(
      monthKeyDates('2027-08-01', off).map(date => `${keyDateDays(date)} ${date.title}`)
    ).toEqual(['2 Holiday', '3–6 Lake Garda', '9 Holiday']);
  });

  test('can be switched off, and are counted once each', () => {
    // The workdays of the holiday are days off, the hike is none.
    expect(overviewStats(Object.values(days))).toMatchObject({ own: 2, events: 5, daysOff: 9 });
    const hidden = overviewDays(
      august,
      sources({
        events: [
          {
            id: 'hike',
            title: 'Hike',
            kind: 'trip',
            color: '',
            from: '2027-08-21',
            to: '2027-08-21',
            photoId: '',
            notes: '',
            createdAt: '',
            updatedAt: '',
          },
        ],
        hidden: ['life:Trip'],
      })
    );
    expect(hidden['2027-08-21'].items).toEqual([]);
  });
});

describe('the switches above the calendar', () => {
  const calendars = [
    { id: 'a', title: 'Kalender', color: '#0088ff', source: 'Exchange' },
    { id: 'b', title: 'Birthdays', color: '#8295af', source: 'Other' },
    { id: 'c', title: 'Kalender', color: '#ff8d28', source: 'Uni' },
    { id: 'd', title: 'Arbeit', color: '#cb30e0', source: 'iCloud' },
  ];
  const own = (id: string, color: string) => ({
    id,
    title: id,
    kind: 'event' as const,
    color,
    from: '2027-01-01',
    to: '2027-01-01',
    photoId: '',
    notes: '',
    createdAt: '',
    updatedAt: '',
  });
  const mine = [own('Thesis', '#d50000'), own('Rome', '#039be5'), own('Plain', '#e67c73')];
  const filters = overviewFilters(calendars, {}, mine);

  test('own entries, birthdays, todos, days off, and one for each calendar imported', () => {
    // One for each meaning the own entries have, in their colours: the key to the calendar.
    // None for a calendar of birthdays (they share one), and none for a calendar that only
    // its birthdays are taken from.
    expect(filters.slice(0, 2)).toMatchObject([
      { label: 'Holiday', color: '#039be5' },
      { label: 'Deadline', color: '#d50000' },
    ]);
    expect(filters.map(filter => filter.key)).toEqual([
      'life:Holiday',
      'life:Deadline',
      FILTER_LIFE,
      FILTER_BIRTHDAYS,
      FILTER_TODOS,
      FILTER_DAYS_OFF,
      'calendar:a',
      'calendar:c',
    ]);
    // Two calendars with one name are told apart by where they come from.
    expect(filters.slice(6).map(filter => filter.label)).toEqual([
      'Kalender · Exchange',
      'Kalender · Uni',
    ]);
    expect(filters[3]).toMatchObject({ label: 'Birthdays', color: BIRTHDAY_COLOR });
    // Without the Mac's calendars (a phone) there are no birthdays to switch.
    expect(overviewFilters([]).map(filter => filter.key)).toEqual([FILTER_TODOS, FILTER_DAYS_OFF]);
    // An own entry that is a birthday is behind the same switch as those of the calendars.
    expect(overviewFilters([], {}, [own('Mum', '#8e24aa')])[0].key).toBe(FILTER_BIRTHDAYS);
    // What is imported is chosen under Settings.
    const chosen: Record<string, CalendarImport> = { a: 'none', b: 'none', c: 'none', d: 'all' };
    expect(overviewFilters(calendars, chosen).map(filter => filter.key)).toEqual([
      FILTER_BIRTHDAYS,
      FILTER_TODOS,
      FILTER_DAYS_OFF,
      'calendar:d',
    ]);
    const none: Record<string, CalendarImport> = { ...chosen, d: 'none' };
    expect(overviewFilters(calendars, none)).toHaveLength(2);
  });

  test('each own entry follows the switch of its meaning', () => {
    const on = (hidden: string[]) =>
      titles(
        overviewDays(['2027-01-01'], sources({ events: mine, hidden }))['2027-01-01'].items
      ).sort();
    expect(on([])).toEqual(['Plain', 'Rome', 'Thesis']);
    expect(on(['life:Deadline'])).toEqual(['Plain', 'Rome']);
    expect(on(['life:Holiday', FILTER_LIFE])).toEqual(['Thesis']);
  });

  test('a click hides or shows one', () => {
    expect(toggleFilter([], 'calendar:a')).toEqual(['calendar:a']);
    expect(toggleFilter(['calendar:a', FILTER_LIFE], 'calendar:a')).toEqual([FILTER_LIFE]);
  });

  test('"only" shows one alone, and again brings everything back', () => {
    const onlyBirthdays = onlyFilter([FILTER_LIFE], FILTER_BIRTHDAYS, filters);
    expect(onlyBirthdays).toEqual([
      'life:Holiday',
      'life:Deadline',
      FILTER_LIFE,
      FILTER_TODOS,
      FILTER_DAYS_OFF,
      'calendar:a',
      'calendar:c',
    ]);
    expect(onlyFilter(onlyBirthdays, FILTER_BIRTHDAYS, filters)).toEqual([]);
    // Another one takes over.
    expect(onlyFilter(onlyBirthdays, FILTER_LIFE, filters)).not.toContain(FILTER_LIFE);
  });

  test('a saved choice drops switches that are gone, once the calendars are known', () => {
    // The switch time blocks once had is gone too.
    const saved = ['blocks', FILTER_TODOS, FILTER_BIRTHDAYS, 'calendar:a', 'calendar:gone', 'junk'];
    expect(knownHidden(saved, filters, true)).toEqual([
      FILTER_TODOS,
      FILTER_BIRTHDAYS,
      'calendar:a',
    ]);
    expect(knownHidden(saved, overviewFilters([]), false)).toEqual([
      FILTER_TODOS,
      FILTER_BIRTHDAYS,
      'calendar:a',
      'calendar:gone',
    ]);
  });

  test('birthdays that were hidden with their calendar stay hidden', () => {
    expect(carryBirthdaysHidden(['calendar:b'], calendars)).toEqual([
      'calendar:b',
      FILTER_BIRTHDAYS,
    ]);
    expect(carryBirthdaysHidden(['calendar:a'], calendars)).toEqual(['calendar:a']);
    expect(carryBirthdaysHidden([FILTER_BIRTHDAYS, 'calendar:b'], calendars)).toEqual([
      FILTER_BIRTHDAYS,
      'calendar:b',
    ]);
  });
});

describe('birthdays, and what is imported from a calendar', () => {
  const calendars = [
    { id: 'work', title: 'Arbeit', color: '#cb30e0', source: 'iCloud' },
    { id: 'private', title: 'Privat', color: '#34aadc', source: 'iCloud' },
    { id: 'contacts', title: 'Birthdays', color: '#8295af', source: 'Other' },
    {
      id: 'holidays',
      title: 'Deutsche Feiertage',
      color: '#cc73e1',
      source: 'Subscribed Calendars',
    },
    { id: 'uni', title: 'Kalender', color: '#ff8d28', source: 'Uni' },
  ];
  const allDay = (id: string, from: string, to: string, calendarId: string, title = id) =>
    entry(id, from, to, { allDay: true, calendarId, title: title.split('@')[0] });
  // Everything the Mac has read, over three years: each time a repeating entry happens has
  // the same item before the @.
  const entries = [
    allDay('ada@1', '2025-03-14', '2025-03-15', 'work'),
    allDay('ada@2', '2026-03-14', '2026-03-15', 'work'),
    allDay('ada@3', '2027-03-14', '2027-03-15', 'work'),
    // Once only, in a calendar that is kept off the page.
    allDay('team day@1', '2026-03-13', '2026-03-14', 'work'),
    entry('standup@1', at('2026-03-10', '09:00'), at('2026-03-10', '09:15'), {
      calendarId: 'work',
    }),
    entry('dinner@1', at('2026-03-10', '19:00'), at('2026-03-10', '21:00'), {
      calendarId: 'private',
    }),
    // A public holiday comes back every year too.
    allDay('neujahr@1', '2026-01-01', '2026-01-02', 'holidays'),
    allDay('neujahr@2', '2027-01-01', '2027-01-02', 'holidays'),
    // Seen once in what was read, but in the calendar of birthdays.
    allDay('anna@1', '2026-03-15', '2026-03-16', 'contacts'),
    // Every year, but three days long; and every month.
    allDay('conference@1', '2026-03-09', '2026-03-12', 'uni'),
    allDay('conference@2', '2027-03-09', '2027-03-12', 'uni'),
    allDay('rent@1', '2026-02-01', '2026-02-02', 'uni'),
    allDay('rent@2', '2026-03-01', '2026-03-02', 'uni'),
  ];
  const week = overviewDates('week', '2026-03-11');
  const shown = (hidden: string[] = [], imports: Record<string, CalendarImport> = {}) =>
    overviewDays(week, sources({ entries, calendars, hidden, imports, todayKey: '2026-03-09' }));

  test('an all-day entry that comes back every year is a birthday, whatever calendar it is in', () => {
    expect(Array.from(birthdayItems(entries, calendars)).sort()).toEqual(['ada', 'anna']);
    // Seen once only, nothing tells that it repeats.
    expect(birthdayItems(entries.slice(1, 2), calendars).size).toBe(0);
    const days = shown();
    expect(days['2026-03-14'].items.find(item => item.title === 'ada')).toMatchObject({
      kind: 'calendar',
      birthday: true,
      color: BIRTHDAY_COLOR,
      source: 'Birthday',
      filter: FILTER_BIRTHDAYS,
    });
    expect(days['2026-03-15'].items[0]).toMatchObject({ title: 'anna', birthday: true });
    expect(days['2026-03-11'].items.find(item => item.title === 'conference')).toMatchObject({
      birthday: false,
      color: '#ff8d28',
    });
    expect(overviewStats(Object.values(days))).toMatchObject({ birthdays: 2, events: 3 });
  });

  test('of the public holidays only the days off are there, unless all are imported', () => {
    const nikolaus = allDay('nikolaus@1', '2025-12-30', '2025-12-31', 'holidays');
    const newYearWeek = (imports: Record<string, CalendarImport>) =>
      overviewDays(
        overviewDates('week', '2026-01-01'),
        sources({ entries: [...entries, nikolaus], calendars, imports, todayKey: '2025-12-29' })
      );
    // The day off has its name without the calendar; what nobody has off is not there.
    const days = newYearWeek({});
    expect(days['2026-01-01']).toMatchObject({ feiertag: 'Neujahr', items: [] });
    expect(days['2025-12-30'].items).toEqual([]);
    expect(overviewFilters(calendars).map(each => each.label)).not.toContain('Deutsche Feiertage');
    const all = newYearWeek({ holidays: 'all' });
    expect(titles(all['2025-12-30'].items)).toEqual(['nikolaus']);
    // In a colour of their own, unlike the birthdays.
    expect(all['2026-01-01'].items[0]).toMatchObject({ title: 'neujahr', color: HOLIDAY_COLOR });
    const colors = new Map(
      overviewFilters(calendars, { holidays: 'all' }).map(each => [each.label, each.color])
    );
    expect(colors.get('Deutsche Feiertage')).toBe(HOLIDAY_COLOR);
    expect(colors.get('Kalender')).toBe('#ff8d28');
    expect(HOLIDAY_COLOR).not.toBe(BIRTHDAY_COLOR);
  });

  test('a calendar gives everything, only its birthdays, or nothing', () => {
    const [work, , contacts] = calendars;
    // Where they start, and what is chosen instead.
    expect(calendarImport(work, {})).toBe('birthdays');
    expect(calendarImport(contacts, {})).toBe('all');
    expect(calendarImport(work, { work: 'none' })).toBe('none');
    const everything = shown([], { work: 'all', private: 'all' });
    expect(titles(everything['2026-03-10'].items)).toEqual(['conference', 'standup@1', 'dinner@1']);
    expect(titles(everything['2026-03-13'].items)).toEqual(['team day']);
    const nothing = shown([], { work: 'none', contacts: 'none', uni: 'none' });
    expect(Object.values(nothing).flatMap(day => day.items)).toEqual([]);
    const noConference = shown([], { uni: 'birthdays' });
    expect(titles(noConference['2026-03-10'].items)).toEqual([]);
  });

  test('from Arbeit and Privat only the birthdays are taken at first', () => {
    const days = shown();
    // Tuesday has a meeting and a dinner in them, Friday an all-day entry.
    expect(titles(days['2026-03-10'].items)).toEqual(['conference']);
    expect(titles(days['2026-03-13'].items)).toEqual([]);
    expect(titles(days['2026-03-14'].items)).toEqual(['ada']);
  });

  test('the birthdays have one switch', () => {
    const days = shown([FILTER_BIRTHDAYS]);
    expect(titles(days['2026-03-11'].items)).toEqual(['conference']);
    expect(days['2026-03-14'].items).toEqual([]);
    expect(days['2026-03-15'].items).toEqual([]);
    // Hiding the calendars they are in does not hide them.
    const still = shown([calendarFilter('work'), calendarFilter('contacts')]);
    expect(titles(still['2026-03-14'].items)).toEqual(['ada']);
    expect(titles(still['2026-03-15'].items)).toEqual(['anna']);
  });
});

describe('planning the year', () => {
  const december = overviewDates('year', '2026-12-01').filter(date => date >= '2026-12-01');
  const days = overviewDays(
    december,
    sources({
      entries: [
        entry('Skiing', '2026-12-27', '2027-01-03', { allDay: true }),
        entry('Anna', '2026-12-28', '2026-12-29', { allDay: true, calendarId: 'birthdays' }),
        entry('Dentist', at('2026-12-22', '08:30'), at('2026-12-22', '09:00')),
        // A calendar of public holidays names the Feiertag again.
        entry('1. weihnachtstag', '2026-12-25', '2026-12-26', { allDay: true }),
      ],
      calendars: [
        { id: 'home', title: 'Home', color: '#22c55e', source: 'iCloud' },
        { id: 'birthdays', title: 'Birthdays', color: '#a855f7', source: 'Other' },
      ],
      // Monday to Thursday, the Friday after Christmas left out, then the next week.
      holidays: new Set(['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-28']),
    })
  );

  test('a day takes the colour of its longest all-day entry', () => {
    expect(dayEvent(days['2026-12-28'])).toMatchObject({ title: 'Skiing', spanDays: 7 });
    expect(dayEvent(days['2026-12-27'])).toMatchObject({ color: '#22c55e' });
    // Appointments with a time do not colour the day.
    expect(dayEvent(days['2026-12-22'])).toBeNull();
    expect(dayEvent(undefined)).toBeNull();
  });

  test('a month lists each entry once, Feiertage on workdays, and holidays in runs', () => {
    const dates = monthKeyDates('2026-12-01', days).map(
      date => `${keyDateDays(date)} ${date.title} [${date.kind}]`
    );
    expect(dates).toEqual([
      // The weekend and the Feiertag do not split the holiday; 26 December is a Saturday.
      '21–28 Holiday (5 days) [holiday]',
      '25 1. Weihnachtstag [feiertag]',
      '27–31 Skiing [event]',
      '28 Anna [event]',
    ]);
    expect(monthKeyDates('2026-12-15', days)[2]).toMatchObject({
      from: '2026-12-27',
      to: '2026-12-31',
      color: '#22c55e',
    });
  });
});

// In these the one that has to give way comes first by its name and in the list.
describe('the colour of a day with several things on it', () => {
  const COLORS = {
    Holiday: '#039be5',
    Event: '#0b8043',
    Social: '#33b679',
    Deadline: '#d50000',
    Trip: '#f4511e',
    Appointment: '#f6bf26',
    Birthday: '#8e24aa',
    Info: '#3f51b5',
    Other: '#616161',
  };
  const own = (
    kind: keyof typeof COLORS,
    title: string,
    from: string,
    to = from,
    photoId = ''
  ): OverviewSources['events'][number] => ({
    id: title,
    title,
    kind: 'event',
    color: COLORS[kind],
    from,
    to,
    photoId,
    notes: '',
    createdAt: '',
    updatedAt: '',
  });
  const may = overviewDates('month', '2027-05-10');
  const on = (extra: Partial<OverviewSources>) => overviewDays(may, sources(extra));
  const photo = 'calendar-0b6f6e5e-2c1d-4a43-9c5b-0d7f5a1f2e3d';
  const exam = { date: '2027-05-12', title: 'Zeugnis', kind: 'Deadline' as const };
  const calendars = [
    { id: 'home', title: 'Home', color: '#22c55e', source: 'iCloud' },
    { id: 'birthdays', title: 'Birthdays', color: '#a855f7', source: 'Other' },
  ];
  const theirs = entry('Ada', '2027-05-12', '2027-05-13', {
    allDay: true,
    calendarId: 'birthdays',
  });

  test('nothing beats a deadline: not a longer own entry, nor a longer one of a calendar', () => {
    const long = {
      events: [own('Trip', 'Alps', '2027-05-10', '2027-05-16', photo)],
      entries: [entry('Agenda', '2027-05-01', '2027-05-31', { allDay: true })],
    };
    const mine = on({ ...long, events: [...long.events, own('Deadline', 'Tax', '2027-05-12')] });
    expect(dayEvent(mine['2027-05-12'])).toMatchObject({ title: 'Tax', color: '#d50000' });
    expect(dayEvent(mine['2027-05-13'])).toMatchObject({ title: 'Alps' });
    const university = on({ ...long, university: [exam] });
    expect(dayEvent(university['2027-05-12'])).toMatchObject({ title: 'Zeugnis' });
    // It breaks the band of the trip, in a month and in a week.
    const week = overviewDates('week', '2027-05-12');
    const bands = lifeBands(week, university);
    expect(bands.map(band => [band.title, band.own, band.from, band.to])).toEqual([
      ['Alps', true, 0, 1],
      ['Zeugnis', false, 2, 2],
      ['Alps', true, 3, 6],
    ]);
  });

  test('everything beats a birthday: an own one, and one of a calendar', () => {
    const plain = entry('Zoo', '2027-05-12', '2027-05-13', { allDay: true });
    const birthday = own('Birthday', 'Bea', '2027-05-12', '2027-05-12', photo);
    const info = { date: '2027-05-12', title: 'Zwischenzeit', kind: 'Info' as const };
    const color = (extra: Partial<OverviewSources>) =>
      dayEvent(on({ calendars, ...extra })['2027-05-12'])?.title;
    expect(color({ events: [birthday] })).toBe('Bea');
    expect(color({ entries: [theirs] })).toBe('Ada');
    expect(color({ events: [birthday], entries: [plain] })).toBe('Zoo');
    expect(color({ entries: [theirs, plain] })).toBe('Zoo');
    expect(color({ events: [birthday], university: [info] })).toBe('Zwischenzeit');
    expect(color({ entries: [theirs], university: [info] })).toBe('Zwischenzeit');
    // Also a day off: it keeps its own colour. (6 May 2027 is Christi Himmelfahrt.)
    expect(color({ entries: [theirs], holidays: new Set(['2027-05-12']) })).toBeUndefined();
    const feiertag = on({ events: [own('Birthday', 'Bea', '2027-05-06')] })['2027-05-06'];
    expect(feiertag.items).toHaveLength(1);
    expect(dayEvent(feiertag)).toBeNull();
    // A Feiertag on a weekend is no day off (1 May 2027 is a Saturday).
    const saturday = on({ events: [own('Birthday', 'Bea', '2027-05-01')] })['2027-05-01'];
    expect(dayEvent(saturday)).toMatchObject({ title: 'Bea' });
    // A birthday's photo is no band over another entry of that day.
    const days = on({ events: [birthday, own('Social', 'Zoo', '2027-05-12')] });
    expect(lifeBands(['2027-05-12'], days)).toMatchObject([{ title: 'Zoo' }]);
  });

  test('between them, what is fixed to one day beats what goes on for many', () => {
    const order = ['Deadline', 'Appointment', 'Event', 'Social', 'Trip', 'Holiday', 'Other'];
    const ranks = [...order.map(kind => `life:${kind}`), 'life', 'calendar:home', 'life:Info'].map(
      filter => colorRank({ filter })
    );
    expect(ranks).toEqual(ranks.map((_rank, index) => index));
    expect(colorRank({ filter: FILTER_BIRTHDAYS })).toBe(ranks.length);
    const days = on({
      events: [
        own('Holiday', 'Alps', '2027-05-10', '2027-05-16', photo),
        own('Event', 'Concert', '2027-05-12'),
      ],
    });
    expect(dayEvent(days['2027-05-12'])).toMatchObject({ title: 'Concert' });
    expect(dayEvent(days['2027-05-11'])).toMatchObject({ title: 'Alps' });
    // In a week both are to be read: the holiday stays one band, with its photo in one piece.
    expect(lifeBands(overviewDates('week', '2027-05-12'), days)).toMatchObject([
      { title: 'Alps', from: 0, to: 6 },
    ]);
  });

  test('is the order of the day too: the deadline first, birthdays after what lasts all day', () => {
    const days = on({
      calendars,
      events: [
        own('Birthday', 'Bea', '2027-05-12'),
        own('Birthday', 'Cleo', '2027-05-12'),
        own('Social', 'Picnic', '2027-05-12'),
      ],
      entries: [theirs, entry('Dentist', at('2027-05-12', '09:00'), at('2027-05-12', '10:00'))],
      university: [exam],
      todos: [todo('Cake', '2027-05-12')],
    });
    expect(titles(days['2027-05-12'].items)).toEqual([
      'Zeugnis',
      'Picnic',
      'Ada',
      'Bea',
      'Cleo',
      'Dentist',
      'Cake',
    ]);
  });

  test('a deadline is named in the year, however many longer entries a month has', () => {
    const days = on({
      events: ['A', 'B', 'C', 'D'].map((title, index) =>
        own('Trip', title, `2027-05-${10 + index * 4}`, `2027-05-${12 + index * 4}`)
      ),
      university: [exam],
    });
    const { shown } = pickKeyDates(monthKeyDates('2027-05-01', days), 4);
    expect(titles(shown)).toContain('Zeugnis');
  });
});

describe('a month with more dates than it has room for', () => {
  const year2027 = overviewDates('year', '2027-12-01');
  const days = overviewDays(
    year2027,
    sources({
      entries: [
        entry('1. Advent', '2027-11-28', '2027-11-29', { allDay: true }),
        entry('Nikolaus', '2027-12-06', '2027-12-07', { allDay: true }),
        entry('Anna', '2027-12-08', '2027-12-09', { allDay: true }),
        entry('Trip', '2027-12-10', '2027-12-13', { allDay: true }),
        entry('Heiligabend', '2027-12-24', '2027-12-25', { allDay: true }),
        // Christmas 2027 is on a weekend: no Feiertag line, so the calendar's entry stays.
        entry('1. Weihnachtstag', '2027-12-25', '2027-12-26', { allDay: true }),
        entry('Silvester', '2027-12-31', '2028-01-01', { allDay: true }),
      ],
      holidays: new Set(['2027-12-27', '2027-12-28', '2027-12-29']),
    })
  );
  const december = monthKeyDates('2027-12-01', days);
  const named = (dates: { from: string; to: string; title: string }[]) =>
    dates.map(date => `${keyDateDays(date)} ${date.title}`);

  test('a Feiertag on a weekend is still named by the calendar that has it', () => {
    expect(named(december)).toEqual([
      '6 Nikolaus',
      '8 Anna',
      '10–12 Trip',
      '24 Heiligabend',
      '25 1. Weihnachtstag',
      '27–29 Holiday (3 days)',
      '31 Silvester',
    ]);
  });

  test('holidays and the longest stay, the rest by the calendar; in the order of the days', () => {
    const { shown, more } = pickKeyDates(december, 4);
    expect(named(shown)).toEqual(['6 Nikolaus', '8 Anna', '10–12 Trip', '27–29 Holiday (3 days)']);
    expect(more).toBe(3);
    expect(pickKeyDates(december, 7)).toEqual({ shown: december, more: 0 });
    expect(named(pickKeyDates(december, 1).shown)).toEqual(['27–29 Holiday (3 days)']);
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
