import moment from 'moment';
import {
  dayEvent,
  datesFrom,
  monthKeyDates,
  overviewDays,
  overviewFilters,
  OverviewSources,
  pickKeyDates,
} from '../../src/util/calendarOverview';
import { UNIVERSITY_DATES } from '../../src/util/universityDates';

const january = datesFrom('2027-01-01', 31);
const show = (extra: Partial<OverviewSources> = {}) =>
  overviewDays(january, {
    events: [],
    university: UNIVERSITY_DATES,
    todos: [],
    projects: [],
    entries: [],
    calendars: [],
    imports: {},
    hidden: [],
    holidays: new Set(),
    todayKey: '2026-12-28',
    startOfDay: '04:00',
    ...extra,
  });
const birthday = (title: string, date: string) => ({
  id: title,
  title,
  kind: 'event' as const,
  color: '#8e24aa',
  from: date,
  to: date,
  photoId: '',
  notes: '',
  createdAt: '',
  updatedAt: '',
});

describe('the dates of the university year', () => {
  test('are real days, in order, each semester with its lectures inside', () => {
    const dates = UNIVERSITY_DATES.map(each => each.date);
    expect(dates.every(date => moment(date, 'YYYY-MM-DD', true).isValid())).toBe(true);
    expect([...dates].sort()).toEqual(dates);
    const on = (title: string) =>
      UNIVERSITY_DATES.filter(each => each.title === title).map(each => each.date);
    expect(on('Lectures start')).toEqual(['2026-10-12', '2027-04-12', '2027-10-18']);
    expect(on('Lectures end')).toEqual(['2027-02-05', '2027-07-16', '2028-02-11']);
    // Lectures start on a Monday and end on a Friday.
    on('Lectures start').forEach(date => expect(moment(date).isoWeekday()).toBe(1));
    on('Lectures end').forEach(date => expect(moment(date).isoWeekday()).toBe(5));
  });

  test('are an info, and a deadline where something has to be done', () => {
    const days = show();
    expect(days['2027-01-26'].items).toMatchObject([
      { title: 'Last day to re-register (summer 2027)', color: '#d50000', filter: 'life:Deadline' },
    ]);
    expect(days['2027-01-12'].items).toMatchObject([{ color: '#3f51b5', filter: 'life:Info' }]);
    expect(
      overviewFilters([], {}, [], UNIVERSITY_DATES).map(({ label, color }) => [label, color])
    ).toEqual(
      expect.arrayContaining([
        ['Deadline', '#d50000'],
        ['Info', '#3f51b5'],
      ])
    );
    // Each behind its switch.
    expect(show({ hidden: ['life:Info'] })['2027-01-12'].items).toEqual([]);
    expect(show({ hidden: ['life:Info'] })['2027-01-26'].items).toHaveLength(1);
  });

  test('a deadline is always among the dates of a month, an info gives way', () => {
    const events = ['02', '03', '06', '09', '12', '17', '20'].map(day =>
      birthday(`Birthday ${day}`, `2027-01-${day}`)
    );
    const days = show({ events });
    const { shown } = pickKeyDates(monthKeyDates('2027-01-01', days), 4);
    expect(shown.map(each => each.title)).toContain('Last day to re-register (summer 2027)');
    // The day itself has the info's colour: everything beats a birthday.
    expect(dayEvent(days['2027-01-12'])).toMatchObject({ color: '#3f51b5' });
  });
});
