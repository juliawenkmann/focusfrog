import {
  calendarHolidays,
  countHolidays,
  enteredHolidays,
  holidayCountLines,
  holidayDaysLabel,
  holidayEventDays,
} from '../../src/util/holidayCount';
import type { LifeEvent } from '../../src/util/lifeEvents';
import { holidayDays, NO_HOLIDAY_CHOICES, toggleHolidayDay } from '../../src/util/timeOff';

const HOLIDAY = '#039be5';
const entry = (title: string, from: string, to = from, color = HOLIDAY): LifeEvent => ({
  id: title,
  title,
  kind: 'event',
  color,
  from,
  to,
  photoId: '',
  notes: '',
  createdAt: '',
  updatedAt: '',
});

describe('the holiday days of the entries', () => {
  test('are their workdays: weekends and Feiertage cost none', () => {
    // Saturday 22 May to Sunday 30 May 2027, with Fronleichnam on the Thursday.
    expect(holidayEventDays(entry('Lake', '2027-05-22', '2027-05-30'))).toEqual([
      '2027-05-24',
      '2027-05-25',
      '2027-05-26',
      '2027-05-28',
    ]);
    expect(holidayEventDays(entry('Weekend', '2027-05-22', '2027-05-23'))).toEqual([]);
  });

  test('only holidays cost some, also those from before colours', () => {
    expect(holidayEventDays(entry('Trip', '2027-05-24', '2027-05-24', '#f4511e'))).toEqual([]);
    expect(holidayEventDays(entry('Birthday', '2027-05-24', '2027-05-24', '#8e24aa'))).toEqual([]);
    const old = { ...entry('Old', '2027-05-24', '2027-05-24', ''), kind: 'holiday' as const };
    expect(holidayEventDays(old)).toEqual(['2027-05-24']);
  });

  test('a day in two entries is one day', () => {
    const events = [entry('A', '2027-05-24', '2027-05-25'), entry('B', '2027-05-25', '2027-05-26')];
    expect(calendarHolidays(events)).toEqual(['2027-05-24', '2027-05-25', '2027-05-26']);
  });
});

describe('the count of a year', () => {
  const events = [
    entry('Alps', '2026-12-28', '2027-01-05'),
    entry('Lake', '2027-05-22', '2027-05-30'),
    entry('Hike', '2027-06-14', '2027-06-14', '#f4511e'),
  ];

  test('tells taken from to come, today being taken, each day in its own year', () => {
    const dates = enteredHolidays(events, NO_HOLIDAY_CHOICES);
    // 28 to 31 December are four workdays; 1 January is a Feiertag, 4 and 5 are two more.
    expect(countHolidays(dates, '2026', '2026-12-29')).toEqual({ taken: 2, toCome: 2, left: 26 });
    expect(countHolidays(dates, '2027', '2026-12-29')).toEqual({ taken: 0, toCome: 6, left: 24 });
    expect(countHolidays(dates, '2027', '2027-05-24')).toEqual({ taken: 3, toCome: 3, left: 24 });
    expect(countHolidays(dates, '2028', '2027-05-24')).toEqual({ taken: 0, toCome: 0, left: 30 });
  });

  test('has the days added on the Hours page too, once each, and not those taken out there', () => {
    const choices = {
      added: ['2027-01-04', '2027-07-05', '2027-07-10'],
      notCounted: ['2027-05-24'],
    };
    const dates = enteredHolidays(events, choices);
    // 4 January is in both; 10 July is a Saturday.
    expect(dates.filter(date => date.startsWith('2027'))).toEqual([
      '2027-01-04',
      '2027-01-05',
      '2027-05-25',
      '2027-05-26',
      '2027-05-28',
      '2027-07-05',
    ]);
  });

  test('goes below zero when more than the allowance is planned', () => {
    const long = enteredHolidays([entry('Long', '2027-07-05', '2027-08-20')], NO_HOLIDAY_CHOICES);
    expect(countHolidays(long, '2027', '2027-01-01').left).toBe(-5);
  });

  test('says what it is made of', () => {
    const choices = { added: ['2027-01-04', '2027-07-05'], notCounted: [] };
    expect(holidayCountLines(events, choices, '2027')).toEqual([
      'Alps, Dec 28 – Jan 5: 2',
      'Lake, May 22 – May 30: 4',
      'Added on the Hours page: 1',
    ]);
    expect([0, 1, 4].map(holidayDaysLabel)).toEqual(['', '1 holiday day', '4 holiday days']);
  });
});

describe('the Hours page', () => {
  const input = {
    days: {},
    manualEntries: [],
    choices: NO_HOLIDAY_CHOICES,
    calendar: calendarHolidays([entry('Lake', '2027-05-24', '2027-05-25')]),
    todayKey: '2027-05-30',
    startOfDay: '04:00',
  };

  test('counts the entries by themselves; a day can be taken out and put back', () => {
    const days = holidayDays(input);
    expect(days).toEqual([
      { date: '2027-05-24', source: 'calendar', counted: true },
      { date: '2027-05-25', source: 'calendar', counted: true },
    ]);
    // Also one that was added by hand before.
    const both = { ...NO_HOLIDAY_CHOICES, added: ['2027-05-24'] };
    const choices = toggleHolidayDay(both, holidayDays({ ...input, choices: both })[0]);
    expect(choices).toEqual({ added: [], notCounted: ['2027-05-24'] });
    const [first] = holidayDays({ ...input, choices });
    expect(first.counted).toBe(false);
    expect(toggleHolidayDay(choices, first)).toEqual(NO_HOLIDAY_CHOICES);
  });
});
