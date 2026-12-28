// A todo to congratulate for each birthday of the coming days, made by whichever device is
// open. It only ever adds: a todo the cloud has seen before, also a deleted one, is left alone
// (KeySync.addNew), and the owner's other todos are never written.
import moment from 'moment';
import { calendarImports } from '~/sync/calendarImport';
import { fetchCalendarFeed } from '~/sync/calendarFeed';
import { activeKeySync, cloudState, onOwnerSignIn } from '~/sync/cloud';
import { birthdaysOn, congratulateTodos } from '~/util/birthdays';
import { birthdayItems, calendarItemId, importsFor } from '~/util/calendarOverview';
import { addDays } from '~/util/dayStrip';
import { LIFE_EVENTS_KEY, normalizeLifeEvents } from '~/util/lifeEvents';

// Made a week ahead, so that a birthday is not missed when FocusFrog stays closed that day.
const DAYS_AHEAD = 7;
// The Mac's calendars are read whole: only across years can an entry be seen to come back.
const FEED_REACH_DAYS = 800;
const CHECK_EVERY_MS = 60 * 60 * 1000;
const SOON_MS = 5 * 1000;

let timer: ReturnType<typeof setTimeout> | null = null;

function checkIn(ms: number): void {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void addBirthdayTodos(), ms);
}

async function addBirthdayTodos(): Promise<void> {
  checkIn(CHECK_EVERY_MS);
  const todos = activeKeySync('todos');
  const events = activeKeySync(LIFE_EVENTS_KEY);
  if (!todos || !events) return;
  await Promise.all([todos.whenReady(), events.whenReady()]);
  const today = moment().format('YYYY-MM-DD');
  const feed = await fetchCalendarFeed(
    addDays(today, -FEED_REACH_DAYS),
    addDays(today, FEED_REACH_DAYS)
  );
  const calendars = feed ? feed.calendars : [];
  const imports = importsFor(calendars, calendarImports.choices, cloudState().email);
  const entries = (feed ? feed.events : []).filter(entry => imports[entry.calendarId] !== 'none');
  const items = birthdayItems(entries, calendars);
  const dates = Array.from({ length: DAYS_AHEAD + 1 }, (_value, index) => addDays(today, index));
  const birthdays = birthdaysOn(dates, normalizeLifeEvents(events.peek()), entries, entry =>
    items.has(calendarItemId(entry))
  );
  const known = todos.peek();
  todos.addNew(
    congratulateTodos(birthdays, Array.isArray(known) ? known : [], new Date().toISOString())
  );
}

// Called when the own entries changed here: a birthday of the next days gets its todo now,
// not in an hour. (Not a listener on the entries: a listener counts as the page that saves
// them, see KeySync.receive.)
export function checkBirthdayTodosSoon(): void {
  if (timer) checkIn(SOON_MS);
}

export function startBirthdayTodos(): void {
  onOwnerSignIn(() => checkIn(SOON_MS));
}
