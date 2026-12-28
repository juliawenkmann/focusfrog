// Keeps the copy of this Mac's calendar entries in the owner's cloud (util/calendarCopy.ts),
// so that the phone can show them. Runs wherever FocusFrog is open on the Mac, and writes only
// months that changed.
import moment from 'moment';
import { calendarImports } from '~/sync/calendarImport';
import { fetchCalendarFeed } from '~/sync/calendarFeed';
import { activeKeySync, cloudState, onOwnerSignIn } from '~/sync/cloud';
import { CalendarCopy, calendarCopy } from '~/util/calendarCopy';
import { importsFor } from '~/util/calendarOverview';
import { addDays } from '~/util/dayStrip';

const COPY_EVERY_MS = 15 * 60 * 1000;
const SOON_MS = 8 * 1000;
const FEED_REACH_DAYS = 800;

let timer: ReturnType<typeof setTimeout> | null = null;

function copyIn(ms: number): void {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void copyCalendars(), ms);
}

async function copyCalendars(): Promise<void> {
  copyIn(COPY_EVERY_MS);
  const sync = activeKeySync('calendarCopy');
  if (!sync) return;
  const today = moment().format('YYYY-MM-DD');
  const feed = await fetchCalendarFeed(
    addDays(today, -FEED_REACH_DAYS),
    addDays(today, FEED_REACH_DAYS)
  );
  // No calendars here (a phone), or not read at the moment: the copy stays as it is.
  if (!feed || feed.status !== 'granted' || !feed.calendars.length) return;
  await sync.whenReady();
  // Nothing is written before the server has said what is there.
  if (!sync.hasServerCopy()) return;
  const imports = importsFor(feed.calendars, calendarImports.choices, cloudState().email);
  const stored = (sync.value() || {}) as CalendarCopy;
  // This year and the one before it, and what lies ahead.
  const first = `${moment().year() - 1}-01`;
  sync.save({ ...stored, ...calendarCopy(feed, imports, first, stored) });
}

// Called when the owner chose what to import: the phone follows soon.
export function copyCalendarsSoon(): void {
  if (timer) copyIn(SOON_MS);
}

export function startCalendarCopy(): void {
  onOwnerSignIn(() => copyIn(SOON_MS));
}
