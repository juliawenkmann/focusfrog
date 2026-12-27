// The Mac's calendar entries for the Calendar page: read from FocusFrog's server on this Mac
// (see serveCalendar in scripts/focusfrog-server.mjs). Read only; never saved or synced.
import { IS_CLOUD_BUILD } from '~/sync/config';
import { macServerOnThisMac } from '~/sync/macBridge';
import { CalendarFeed, normalizeCalendarFeed } from '~/util/calendarEntries';

// Where to ask: the page's own server on the Mac, or (the hosted page) FocusFrog's server on
// this Mac. None on a phone.
export function calendarFeedSource(): string | null {
  if (!IS_CLOUD_BUILD) return '/focusfrog-calendar';
  const server = macServerOnThisMac();
  return server ? `${server}/focusfrog-calendar` : null;
}

// The entries from `from` through `to`; null when there are no calendars here, or the server
// cannot be reached.
export async function fetchCalendarFeed(from: string, to: string): Promise<CalendarFeed | null> {
  const source = calendarFeedSource();
  if (!source) return null;
  try {
    const response = await fetch(`${source}?from=${from}&to=${to}`, { cache: 'no-store' });
    return response.ok ? normalizeCalendarFeed(await response.json()) : null;
  } catch (error) {
    return null;
  }
}
