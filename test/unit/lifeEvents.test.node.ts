import {
  isCalendarPhotoId,
  LifeEvent,
  lifeEventDays,
  lifeEventKind,
  lifeEventWhen,
  mergeLifeEvents,
  newCalendarPhotoId,
  normalizeLifeEvents,
} from '../../src/util/lifeEvents';

const event = (id: string, from: string, to: string, extra = {}): LifeEvent => ({
  id,
  title: id,
  kind: 'holiday',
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
