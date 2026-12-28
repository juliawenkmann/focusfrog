import {
  DEFAULT_EVENT_COLOR,
  EVENT_COLORS,
  isCalendarPhotoId,
  LifeEvent,
  lifeEventColor,
  lifeEventDays,
  lifeEventInk,
  lifeEventKind,
  lifeEventMeaning,
  lifeEventWhen,
  mergeLifeEvents,
  newCalendarPhotoId,
  normalizeLifeEvents,
  restoreColors,
} from '../../src/util/lifeEvents';

const event = (id: string, from: string, to: string, extra = {}): LifeEvent => ({
  id,
  title: id,
  kind: 'holiday',
  color: '',
  from,
  to,
  photoId: '',
  notes: '',
  createdAt: '2026-12-27T10:00:00.000Z',
  updatedAt: '2026-12-27T10:00:00.000Z',
  ...extra,
});

describe('own calendar entries', () => {
  test('are read safely, in the order of the calendar', () => {
    const photo = newCalendarPhotoId();
    const events = normalizeLifeEvents([
      event('Garda', '2027-08-03', '2027-08-14', { photoId: photo }),
      event('Hike', '2027-05-08', '2027-05-08', { kind: 'trip' }),
      // An end before the start becomes a single day; an unknown kind a plain event.
      { ...event('Slip', '2027-06-10', '2027-06-01'), kind: 'party', photoId: 'someone-elses' },
      { ...event('No day', 'soon', 'later') },
      { ...event('', '2027-01-01', '2027-01-01'), title: '   ' },
      null,
    ]);
    expect(events.map(each => each.id)).toEqual(['Hike', 'Slip', 'Garda']);
    expect(events[1]).toMatchObject({ to: '2027-06-10', kind: 'event', photoId: '' });
    expect(events[2].photoId).toBe(photo);
    expect(normalizeLifeEvents('nothing')).toEqual([]);
  });

  test('a photo id is only one of the calendar’s own', () => {
    expect(isCalendarPhotoId(newCalendarPhotoId())).toBe(true);
    expect(isCalendarPhotoId('background-0b6f6e5e-2c1d-4a43-9c5b-0d7f5a1f2e3d')).toBe(false);
    expect(isCalendarPhotoId('')).toBe(false);
  });

  test('this device and the Mac’s server: every entry of either, the newer of two', () => {
    const local = [
      event('Garda', '2027-08-03', '2027-08-16', { updatedAt: '2026-12-28T09:00:00.000Z' }),
      event('Only here', '2027-02-01', '2027-02-01'),
    ];
    const server = [
      event('Garda', '2027-08-03', '2027-08-14'),
      event('Only there', '2027-03-01', '2027-03-02'),
    ];
    const merged = mergeLifeEvents(local, server);
    expect(merged.map(each => each.id)).toEqual(['Only here', 'Only there', 'Garda']);
    expect(merged[2].to).toBe('2027-08-16');
  });

  test('says how long and when', () => {
    expect(lifeEventDays(event('a', '2027-08-03', '2027-08-14'))).toBe(12);
    expect(lifeEventWhen(event('a', '2027-08-03', '2027-08-14'))).toBe('Aug 3 – 14, 2027');
    expect(lifeEventWhen(event('a', '2027-05-08', '2027-05-08'))).toBe('Sat, May 8, 2027');
    expect(lifeEventWhen(event('a', '2026-12-28', '2027-01-03'))).toBe(
      'Dec 28, 2026 – Jan 3, 2027'
    );
    expect(lifeEventWhen(event('a', '2027-07-30', '2027-08-02'))).toBe('Jul 30 – Aug 2, 2027');
    expect(lifeEventKind('trip')).toMatchObject({ label: 'Day trip' });
    expect(lifeEventKind('whatever').value).toBe('event');
  });
});

describe('an entry’s colour', () => {
  test('is one of Google Calendar’s eleven, each with an ink that reads on it', () => {
    expect(EVENT_COLORS.map(color => `${color.name}: ${color.meaning}`)).toEqual([
      'Peacock: Holiday',
      'Basil: Event',
      'Sage: Social',
      'Tomato: Deadline',
      'Tangerine: Trip',
      'Banana: Appointment',
      'Grape: Birthday',
      'Blueberry: Info',
      'Graphite: Other',
      'Flamingo: ',
      'Lavender: ',
    ]);
    expect(EVENT_COLORS.every(color => /^#[0-9a-f]{6}$/.test(color.value))).toBe(true);
    expect(EVENT_COLORS.map(color => color.value)).toContain(DEFAULT_EVENT_COLOR);
    expect(lifeEventInk('#f6bf26')).toBe('#1f2937');
    expect(lifeEventInk('#3f51b5')).toBe('#ffffff');
    expect(lifeEventInk('#123456')).toBe('#ffffff');
  });

  test('an entry from before colours keeps the colour of its kind', () => {
    const [old, picked, odd] = normalizeLifeEvents([
      { ...event('a', '2027-01-01', '2027-01-01'), color: undefined },
      event('b', '2027-01-02', '2027-01-02', { color: '#8E24AA' }),
      event('c', '2027-01-03', '2027-01-03', { kind: 'trip', color: 'purple' }),
    ]);
    expect(old.color).toBe('');
    expect(lifeEventColor(old)).toBe('#039be5');
    expect(lifeEventMeaning(old)).toBe('Holiday');
    expect(picked.color).toBe('#8e24aa');
    expect(lifeEventColor(picked)).toBe('#8e24aa');
    expect(odd.color).toBe('');
    expect(lifeEventColor(odd)).toBe('#f4511e');
    expect(lifeEventMeaning({ kind: 'event', color: '#e67c73' })).toBe('');
  });

  test('what a later version adds to an entry is kept, in a fixed order', () => {
    const [kept] = normalizeLifeEvents([
      { zebra: 1, ...event('a', '2027-01-01', '2027-01-01'), place: 'Rome' },
    ]);
    expect(kept).toMatchObject({ place: 'Rome', zebra: 1 });
    expect(Object.keys(kept)).toEqual([
      'id',
      'title',
      'kind',
      'color',
      'from',
      'to',
      'photoId',
      'notes',
      'createdAt',
      'updatedAt',
      'place',
      'zebra',
    ]);
  });

  test('is put back when an older copy of the app saved the entry without it', () => {
    const mine = [
      event('same', '2027-01-01', '2027-01-01', { color: '#d50000' }),
      event('changed since', '2027-01-02', '2027-01-02', { color: '#d50000' }),
      event('never had one', '2027-01-03', '2027-01-03'),
    ];
    const cloud = [
      event('same', '2027-01-01', '2027-01-01'),
      event('changed since', '2027-01-02', '2027-01-02', {
        updatedAt: '2026-12-29T08:00:00.000Z',
      }),
      event('never had one', '2027-01-03', '2027-01-03'),
      event('new to this device', '2027-01-04', '2027-01-04', { color: '#039be5' }),
    ];
    expect(restoreColors(cloud, mine).map(each => each.color)).toEqual([
      '#d50000',
      '',
      '',
      '#039be5',
    ]);
    // Nothing to put back: the very same list.
    expect(restoreColors(mine, mine)).toEqual(mine);
  });
});
