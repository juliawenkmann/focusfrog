import { calendarCopy, readCalendarCopy } from '../../src/util/calendarCopy';
import type { CalendarFeed } from '../../src/util/calendarEntries';
import { CalendarImport, overviewDays, overviewFilters } from '../../src/util/calendarOverview';
import { contentOf } from '../../src/sync/model';

const entry = (id: string, calendarId: string, start: string, end: string, extra = {}) => ({
  id,
  calendarId,
  title: id.split('@')[0],
  location: '',
  start,
  end,
  allDay: true,
  busy: true,
  ...extra,
});
const feed: CalendarFeed = {
  status: 'granted',
  from: '2025-01-01',
  to: '2028-12-31',
  calendars: [
    { id: 'mine', title: 'me@example.com', color: '#7986cb', source: 'Google' },
    { id: 'work', title: 'Work', color: '#ff0000', source: 'Exchange' },
    { id: 'club', title: 'Club', color: '#00ff00', source: 'iCloud' },
  ],
  events: [
    entry('Concert@1', 'mine', '2027-01-05T19:00:00.000Z', '2027-01-05T21:00:00.000Z', {
      allDay: false,
      location: 'Hall',
    }),
    entry('Camping@1', 'mine', '2027-01-30', '2027-02-02'),
    entry('Old@1', 'mine', '2025-06-01', '2025-06-02'),
    ...[2026, 2027, 2028].map(year =>
      entry(`Ada@${year}`, 'work', `${year}-01-12`, `${year}-01-13`)
    ),
    entry('Secret review@1', 'work', '2027-01-12', '2027-01-13'),
    entry('Club night@1', 'club', '2027-01-20', '2027-01-21'),
  ],
};
const imports: Record<string, CalendarImport> = { mine: 'all', work: 'birthdays', club: 'none' };
const copy = (from = feed, stored = {}) => calendarCopy(from, imports, '2026-01', stored);

describe('the copy of the calendars for the phone', () => {
  test('holds what is imported and nothing else', () => {
    const text = JSON.stringify(copy());
    expect(text).toContain('Concert');
    expect(text).toContain('Ada');
    // Not imported, not a birthday, too long ago: it stays on the Mac.
    expect(text).not.toMatch(/Club|Secret|Old/);
    expect(Object.keys(copy()).sort()).toEqual(['2026-01', '2027-01', '2028-01', 'calendars']);
  });

  test('is shown on the phone as on the Mac', () => {
    const read = readCalendarCopy(JSON.parse(JSON.stringify(copy())));
    const dates = ['2027-01-05', '2027-01-12', '2027-01-20', '2027-01-31'];
    const show = (from: CalendarFeed, taken: Record<string, CalendarImport>) =>
      overviewDays(dates, {
        events: [],
        todos: [],
        projects: [],
        entries: from.events,
        calendars: from.calendars,
        imports: taken,
        hidden: [],
        holidays: new Set(),
        todayKey: '2027-01-01',
        startOfDay: '04:00',
      });
    const what = (days: ReturnType<typeof show>) =>
      dates.map(date =>
        days[date].items.map(({ title, time, color, birthday, source, spanDays }) => ({
          title,
          time,
          color,
          birthday,
          source,
          spanDays,
        }))
      );
    expect(read).not.toBeNull();
    expect(what(show(read?.feed as CalendarFeed, read?.imports || {}))).toEqual(
      what(show(feed, imports))
    );
    expect(show(read?.feed as CalendarFeed, read?.imports || {})['2027-01-12'].items).toMatchObject(
      [{ title: 'Ada', birthday: true }]
    );
    expect(
      overviewFilters(read?.feed.calendars || [], read?.imports).map(each => each.label)
    ).toEqual(overviewFilters(feed.calendars, imports).map(each => each.label));
  });

  test('changes only the months that changed, whatever the order or the ids of the Mac', () => {
    const before = copy();
    const shuffled = {
      ...feed,
      events: [...feed.events].reverse().map(each => ({ ...each, id: `new-${each.id}` })),
    };
    const same = copy(shuffled, before);
    Object.keys(before).forEach(id => expect(contentOf(same[id])).toBe(contentOf(before[id])));
    // An appointment that is gone empties its month there too.
    const without = copy(
      { ...feed, events: feed.events.filter(e => e.calendarId !== 'mine') },
      before
    );
    const changed = Object.keys(before).filter(
      id => contentOf(without[id]) !== contentOf(before[id])
    );
    expect(changed).toEqual(['2027-01']);
    expect(JSON.stringify(without)).not.toContain('Concert');
  });

  test('nothing is read from what is no copy', () => {
    expect(readCalendarCopy(null)).toBeNull();
    expect(readCalendarCopy({ '2027-01': { entries: [] } })).toBeNull();
    expect(
      readCalendarCopy({ calendars: { calendars: [null, { id: 'x' }] }, '2027-01': { entries: 5 } })
        ?.feed.events
    ).toEqual([]);
  });
});
