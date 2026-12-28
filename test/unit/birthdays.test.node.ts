import { KeySync, SnapshotInfo } from '../../src/sync/engine';
import { KEY_SPECS, RemoteDocs } from '../../src/sync/model';
import {
  birthdayName,
  birthdaysOn,
  congratulateTodos,
  isBirthdayOn,
  newBirthdays,
  readBirthdayList,
  samePerson,
} from '../../src/util/birthdays';
import {
  importsFor,
  lifeBands,
  monthKeyDates,
  overviewDays,
  overviewFilters,
  overviewStats,
} from '../../src/util/calendarOverview';
import type { LifeEvent } from '../../src/util/lifeEvents';

const birthday = (title: string, day: string, extra = {}): LifeEvent => ({
  id: title,
  title,
  kind: 'event',
  color: '#8e24aa',
  from: `2027-${day}`,
  to: `2027-${day}`,
  photoId: '',
  notes: '',
  createdAt: '',
  updatedAt: '',
  ...extra,
});

describe('birthdays', () => {
  test('a title says whose it is', () => {
    expect(birthdayName('Ada’s 26th Birthday')).toBe('Ada');
    expect(birthdayName('Ada ♡ ♡’s 20th Birthday')).toBe('Ada');
    expect(birthdayName("Grace's birthday")).toBe('Grace');
    expect(birthdayName('Geburtstag von Emmy Noether')).toBe('Emmy Noether');
    expect(birthdayName('Alan hat Geburtstag')).toBe('Alan');
    expect(birthdayName('Alan <3')).toBe('Alan');
    expect(birthdayName('Kurt G.')).toBe('Kurt G.');
    // One's own, and one that names nobody.
    expect(birthdayName('Herzlichen Glückwunsch zum Geburtstag!')).toBe('');
    expect(birthdayName('Geburtstag')).toBe('');
  });

  test('two names for one person', () => {
    expect(samePerson('Ada’s 26th Birthday', 'Ada')).toBe(true);
    expect(samePerson('Hypat…', 'Hypatia of Alexandria')).toBe(true);
    expect(samePerson('Ada', 'Adam')).toBe(false);
    expect(samePerson('Grace', 'Alan')).toBe(false);
  });

  test('a list is read line by line', () => {
    const { birthdays, unread } = readBirthdayList(
      '3 Jan Ada\n06.01. Grace H.\n2027-02-14 Alan\n7. März Emmy\nDec 9: Kurt\n\n29.02. Leap\nnonsense\n31.02. Nobody'
    );
    expect(birthdays.map(each => `${each.day} ${each.name}`)).toEqual([
      '01-03 Ada',
      '01-06 Grace H.',
      '02-14 Alan',
      '03-07 Emmy',
      '12-09 Kurt',
      '02-29 Leap',
    ]);
    expect(unread).toEqual(['nonsense', '31.02. Nobody']);
    // What is there already is not added again, nor one twice in the list.
    const listed = [...birthdays, { day: '01-03', name: 'Ada L.' }];
    expect(newBirthdays(listed, [birthday('Grace', '01-06')]).map(each => each.name)).toEqual([
      'Ada',
      'Alan',
      'Emmy',
      'Kurt',
      'Leap',
    ]);
  });

  test('come back every year, as a line of their day and not as a band', () => {
    expect(isBirthdayOn({ from: '2028-02-29' }, '2027-02-28')).toBe(true);
    expect(isBirthdayOn({ from: '2028-02-29' }, '2028-02-28')).toBe(false);
    const dates = ['2029-04-22', '2029-04-23'];
    const sources = {
      events: [birthday('Ada', '04-22'), birthday('Trip', '04-22', { color: '#f4511e' })],
      todos: [],
      projects: [],
      entries: [
        ...[2028, 2029].map(year => ({
          id: `x@${year}`,
          calendarId: 'c',
          title: 'Ada Lovelace',
          location: '',
          start: `${year}-04-22`,
          end: `${year}-04-23`,
          allDay: true,
          busy: false,
        })),
      ],
      calendars: [{ id: 'c', title: 'Family', color: '#123456', source: 'iCloud' }],
      imports: {},
      hidden: [],
      holidays: new Set<string>(),
      todayKey: '2029-01-01',
      startOfDay: '04:00',
    };
    const days = overviewDays(dates, sources);
    // Once, though a calendar has it too; the trip of 2027 is over.
    expect(days['2029-04-22'].items.map(item => item.title)).toEqual(['Ada']);
    expect(days['2029-04-22'].items[0]).toMatchObject({ birthday: true, spanDays: 1 });
    expect(lifeBands(dates, days)).toEqual([]);
    expect(monthKeyDates('2029-04-01', days)[0]).toMatchObject({ title: 'Ada', kind: 'event' });
    expect(overviewStats(Object.values(days))).toMatchObject({ birthdays: 1, own: 0 });
  });

  test('only the own account is imported whole, the others give their birthdays', () => {
    const calendars = [
      { id: 'mine', title: 'me@example.com', color: '', source: 'Google' },
      { id: 'work', title: 'Work', color: '', source: 'Exchange' },
      { id: 'chosen', title: 'Club', color: '', source: 'iCloud' },
    ];
    expect(importsFor(calendars, { chosen: 'all' }, 'me@example.com')).toEqual({
      mine: 'all',
      work: 'birthdays',
      chosen: 'all',
    });
    // Also while the own account is not on this Mac: the others have no switch and no colour
    // in the key then.
    const others = calendars.slice(1);
    const imports = importsFor(others, {}, 'me@example.com');
    expect(imports).toEqual({ work: 'birthdays', chosen: 'birthdays' });
    expect(overviewFilters(others, imports).map(filter => filter.label)).toEqual([
      'Birthdays',
      'Todos',
      'Days off',
    ]);
    // Signed out, nobody's account is known: all are taken.
    expect(importsFor(others, {})).toEqual({ work: 'all', chosen: 'all' });
  });
});

describe('a todo to congratulate', () => {
  // A cloud shared by devices, which returns fields in an order of its own.
  function cloud() {
    const docs: RemoteDocs = new Map();
    const listeners: ((all: RemoteDocs, info: SnapshotInfo) => void)[] = [];
    const written: string[] = [];
    const scrambled = () =>
      new Map(
        Array.from(docs).map(([id, doc]) => {
          const item = doc.item as Record<string, unknown>;
          return [id, { ...doc, item: Object.fromEntries(Object.entries(item).reverse()) }];
        })
      ) as RemoteDocs;
    const emit = () => listeners.forEach(listener => listener(scrambled(), { fromCache: false }));
    const device = (name: string) => {
      const sync = new KeySync(
        KEY_SPECS.todos,
        {
          listen: (_spec, onDocs) => {
            listeners.push(onDocs);
            onDocs(scrambled(), { fromCache: false });
            return () => undefined;
          },
          write: async (_spec, writes) => {
            writes.forEach(([id, doc]) => {
              docs.set(id, doc as never);
              written.push(id);
            });
            emit();
          },
        },
        () => ({ updatedAt: new Date().toISOString(), device: name })
      );
      sync.start();
      return sync;
    };
    return { docs, written, device };
  }
  const now = '2027-04-20T08:00:00.000Z';
  const events = [birthday('Ada', '04-22'), birthday('Grace', '09-01')];
  const add = (sync: KeySync, own = events) =>
    sync.addNew(
      congratulateTodos(birthdaysOn(['2027-04-21', '2027-04-22'], own), sync.peek() as never[], now)
    );

  test('is made once, by whichever device, and leaves every other todo alone', () => {
    const { docs, written, device } = cloud();
    const mac = device('mac');
    const phone = device('phone');
    const mine = { id: 'todo-1', title: 'Mine' };
    mac.value();
    mac.save([mine]);
    expect(add(mac)).toBe(true);
    add(phone);
    add(mac);
    expect(written).toEqual(['todo-1', 'birthday-2027-04-22-ada']);
    expect(docs.get('birthday-2027-04-22-ada')?.item).toMatchObject({
      title: 'Congratulate Ada',
      dueDate: '2027-04-22',
      repeat: 'none',
      completed: false,
    });
    // The same person under a longer name (from a calendar) gets no second one.
    add(phone, [birthday('Ada Lovelace', '04-22')]);
    expect(written).toHaveLength(2);
  });

  test('that was deleted is not made again', () => {
    const { docs, written, device } = cloud();
    const phone = device('phone');
    add(phone);
    phone.value();
    phone.save([]);
    expect(docs.get('birthday-2027-04-22-ada')?.deletedAt).toBeTruthy();
    add(phone);
    add(device('phone, opened again'));
    expect(written).toEqual(['birthday-2027-04-22-ada', 'birthday-2027-04-22-ada']);
  });

  test('is the same when the Todos page saves back what arrives', () => {
    const { written, device } = cloud();
    const phone = device('phone');
    let arrivals = 0;
    phone.onChange(value => {
      arrivals += 1;
      if (arrivals < 20) phone.save(value);
    });
    phone.value();
    add(phone);
    expect(written).toEqual(['birthday-2027-04-22-ada']);
  });
});
