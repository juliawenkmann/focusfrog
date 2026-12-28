// Birthdays: the owner's own entries of that kind (they come back every year), and those of
// the Mac's calendars. Whose they are, which two are the same person's, a list of them read
// from text, and the todos to congratulate. Pure functions.
import moment from 'moment';
import type { CalendarEntry, CalendarInfo } from '~/util/calendarEntries';
import { LifeEvent, lifeEventMeaning } from '~/util/lifeEvents';

const DATE = 'YYYY-MM-DD';

export const isBirthdayEvent = (event: Pick<LifeEvent, 'color' | 'kind'>) =>
  lifeEventMeaning(event) === 'Birthday';

// Is it this birthday's day? 29 February is kept on the 28th in the other years.
export function isBirthdayOn(event: Pick<LifeEvent, 'from'>, date: string): boolean {
  const [born, day] = [event.from.slice(5), date.slice(5)];
  if (born === day) return true;
  return born === '02-29' && day === '02-28' && !moment(date, DATE).isLeapYear();
}

// "Ada’s 26th Birthday" -> "Ada", "Geburtstag von Ada" -> "Ada", "Ada" -> "Ada". '' for
// the owner's own (calendars congratulate: "Herzlichen Glückwunsch", "Happy birthday!") and
// for a title that names nobody.
export function birthdayName(title: string): string {
  const text = title.trim();
  if (/^(herzliche[nr]? gl|alles gute|happy birthday)/i.test(text)) return '';
  const name =
    text.match(/^(.+?)[’'`]s?\s+(?:\d+\w*\.?\s+)?(?:birthday|geburtstag)\b/i)?.[1] ||
    text.match(/^geburtstag[:\s-]+(?:von\s+|of\s+)?(.+)$/i)?.[1] ||
    text.match(/^(.+?)\s+(?:hat\s+)?(?:\d+\w*\.?\s+)?(?:geburtstag|birthday)$/i)?.[1] ||
    text;
  if (/^(geburtstag|birthday)$/i.test(name)) return '';
  // Without the hearts behind it.
  return name.replace(/<3/g, '').replace(/[^\p{L}\p{N}.…)]+$/u, '') || name;
}

const firstWord = (name: string) =>
  (name.trim().split(/\s+/)[0] || '')
    .normalize('NFD')
    .replace(/[^\p{L}]/gu, '')
    .toLocaleLowerCase();

// Two names for one person, on the same day: "Ada" and "Ada Lovelace", "Hypat…" and "Hypatia".
export function samePerson(a: string, b: string): boolean {
  const [one, other] = [firstWord(birthdayName(a)), firstWord(birthdayName(b))];
  if (!one || !other) return false;
  if (one === other) return true;
  return (
    Math.min(one.length, other.length) >= 4 && (one.startsWith(other) || other.startsWith(one))
  );
}

/* A list of birthdays, read from text */

export interface ListedBirthday {
  // "MM-DD"
  day: string;
  name: string;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const GERMAN: Record<string, string> = {
  mär: 'mar',
  mae: 'mar',
  mai: 'may',
  okt: 'oct',
  dez: 'dec',
};

function monthOf(text: string): number {
  const short = text.slice(0, 3).toLocaleLowerCase();
  return MONTHS.indexOf(GERMAN[short] || short) + 1;
}

// One line, one birthday: a day and a name ("03.01. Ada", "3 Jan Ada", "Jan 3 Ada",
// "2027-01-03 Ada"). `unread` are the lines that are not one.
export function readBirthdayList(text: string): { birthdays: ListedBirthday[]; unread: string[] } {
  const birthdays: ListedBirthday[] = [];
  const unread: string[] = [];
  text
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean)
    .forEach(line => {
      const iso = line.match(/^(?:\d{4}-)(\d{2})-(\d{2})[\s:,–-]+(.+)$/);
      const dotted = line.match(/^(\d{1,2})\.\s*(\d{1,2})\.?(?:\d{4})?[\s:,–-]+(.+)$/);
      const dayFirst = line.match(/^(\d{1,2})\.?\s+(\p{L}{3,})\.?[\s:,–-]+(.+)$/u);
      const monthFirst = line.match(/^(\p{L}{3,})\.?\s+(\d{1,2})[\s:,–-]+(.+)$/u);
      const [month, date, name] = iso
        ? [Number(iso[1]), Number(iso[2]), iso[3]]
        : dotted
        ? [Number(dotted[2]), Number(dotted[1]), dotted[3]]
        : dayFirst
        ? [monthOf(dayFirst[2]), Number(dayFirst[1]), dayFirst[3]]
        : monthFirst
        ? [monthOf(monthFirst[1]), Number(monthFirst[2]), monthFirst[3]]
        : [0, 0, ''];
      // Any leap year: 29 February is a birthday too.
      const value = moment([2028, month - 1, date]);
      if (month > 0 && value.isValid() && name.trim()) {
        birthdays.push({ day: value.format('MM-DD'), name: name.trim() });
      } else unread.push(line);
    });
  return { birthdays, unread };
}

// Those that are not among the own entries yet (nor twice in the list).
export function newBirthdays(listed: ListedBirthday[], events: LifeEvent[]): ListedBirthday[] {
  const known = events
    .filter(isBirthdayEvent)
    .map(event => ({ day: event.from.slice(5), name: event.title }));
  return listed.filter(each => {
    const twice = known.some(other => other.day === each.day && samePerson(other.name, each.name));
    if (!twice) known.push(each);
    return !twice;
  });
}

/* A todo for each birthday: to congratulate */

export interface Birthday {
  date: string;
  name: string;
}

// The birthdays on these dates: the own entries, and those of the Mac's calendars (`items`,
// by calendarItemId) that are nobody of these.
export function birthdaysOn(
  dates: string[],
  events: LifeEvent[],
  entries: CalendarEntry[] = [],
  isBirthday: (entry: CalendarEntry) => boolean = () => false
): Birthday[] {
  return dates.flatMap(date => {
    const names = [
      ...events.filter(each => isBirthdayEvent(each) && isBirthdayOn(each, date)).map(e => e.title),
      ...entries.filter(each => each.start === date && isBirthday(each)).map(each => each.title),
    ].map(birthdayName);
    return names
      .filter(
        (name, index) => name && !names.slice(0, index).some(other => samePerson(other, name))
      )
      .map(name => ({ date, name }));
  });
}

// One id for one birthday in one year, whichever device makes it: two devices then make one
// todo, and one that was deleted is not made again.
export const congratulateId = (birthday: Birthday) =>
  `birthday-${birthday.date}-${firstWord(birthday.name) || 'someone'}`;

interface KnownTodo {
  id: string;
  title: string;
  dueDate: string;
}

const CONGRATULATE = 'Congratulate ';

// The todos to add, complete as the Todos page keeps them. `known` are the todos there are:
// a birthday that has one under a slightly different name gets no second.
export function congratulateTodos(birthdays: Birthday[], known: KnownTodo[], now: string) {
  return birthdays
    .filter(
      birthday =>
        !known.some(
          todo =>
            String(todo.id).startsWith(`birthday-${birthday.date}-`) &&
            samePerson(String(todo.title).replace(CONGRATULATE, ''), birthday.name)
        )
    )
    .map(birthday => ({
      id: congratulateId(birthday),
      title: `${CONGRATULATE}${birthday.name}`,
      notes: '',
      projectId: '',
      area: 'personal',
      dueDate: birthday.date,
      dueTime: '',
      repeat: 'none',
      repeatEvery: 2,
      important: false,
      urgent: false,
      completed: false,
      completedAt: '',
      completedCount: 0,
      lastCompletedAt: '',
      createdAt: now,
      updatedAt: now,
    }));
}

// Is this calendar of the account with this address?
export const isCalendarOf = (calendar: CalendarInfo, email: string) =>
  Boolean(email) &&
  [calendar.title, calendar.source].some(
    each => each.trim().toLocaleLowerCase() === email.trim().toLocaleLowerCase()
  );
