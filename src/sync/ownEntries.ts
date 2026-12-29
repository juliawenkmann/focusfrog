// The Calendar page's own entries, for pages that only read them (the holidays on the Hours
// page). Nothing is saved here.
import { peekStoredValue } from '~/util/focusfrogStorage';
import {
  LIFE_EVENTS_KEY,
  LIFE_EVENTS_LOCAL_KEY,
  LifeEvent,
  mergeLifeEvents,
  normalizeLifeEvents,
} from '~/util/lifeEvents';

function localCopy(): LifeEvent[] {
  try {
    return normalizeLifeEvents(JSON.parse(localStorage.getItem(LIFE_EVENTS_LOCAL_KEY) || '[]'));
  } catch (err) {
    return [];
  }
}

// The cloud's, or without it what this device and the Mac's server have.
export async function peekLifeEvents(): Promise<LifeEvent[]> {
  const stored = await peekStoredValue(LIFE_EVENTS_KEY);
  const events = normalizeLifeEvents(stored.value);
  return stored.fromCloud ? events : mergeLifeEvents(localCopy(), events);
}
