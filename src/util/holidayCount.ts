// How many holiday days were taken and are still to come, from what the owner entered: the
// Holiday entries of the Calendar page, and the days added on the Hours page. Weekends and
// Feiertage cost none (util/timeOff.ts). Pure functions.
import moment from 'moment';
import { LifeEvent, lifeEventMeaning } from '~/util/lifeEvents';
import { HolidayChoices, HOLIDAYS_PER_YEAR, workdaysBetween } from '~/util/timeOff';

export const isHolidayEvent = (event: Pick<LifeEvent, 'color' | 'kind'>) =>
  lifeEventMeaning(event) === 'Holiday';

// The holiday days an own entry costs, by date: none for what is not a holiday.
export const holidayEventDays = (event: Pick<LifeEvent, 'color' | 'kind' | 'from' | 'to'>) =>
  isHolidayEvent(event) ? workdaysBetween(event.from, event.to) : [];

// Those of all own entries, a day that is in two of them once.
export const calendarHolidays = (events: LifeEvent[]): string[] =>
  Array.from(new Set(events.flatMap(holidayEventDays))).sort();

// Every holiday day entered, but for those the owner said were none (on the Hours page).
export function enteredHolidays(events: LifeEvent[], choices: HolidayChoices): string[] {
  const added = choices.added.flatMap(date => workdaysBetween(date, date));
  const none = new Set(choices.notCounted);
  return Array.from(new Set([...calendarHolidays(events), ...added]))
    .filter(date => !none.has(date))
    .sort();
}

export interface HolidayCount {
  // Up to today, and after it.
  taken: number;
  toCome: number;
  // Of the year's allowance; below zero when it is used up.
  left: number;
}

export function countHolidays(dates: string[], year: string, todayKey: string): HolidayCount {
  const ofYear = dates.filter(date => date.startsWith(`${year}-`));
  const taken = ofYear.filter(date => date <= todayKey).length;
  return { taken, toCome: ofYear.length - taken, left: HOLIDAYS_PER_YEAR - ofYear.length };
}

// "1 holiday day", "10 holiday days"; '' for none.
export const holidayDaysLabel = (days: number) =>
  days === 0 ? '' : `${days} holiday ${days === 1 ? 'day' : 'days'}`;

// What the count of a year is made of, a line for each entry ("Alps, Jan 18 – Jan 29: 10"),
// and one for the days that are only on the Hours page.
export function holidayCountLines(
  events: LifeEvent[],
  choices: HolidayChoices,
  year: string
): string[] {
  const label = (date: string) => moment(date, 'YYYY-MM-DD').format('MMM D');
  const known = new Set(calendarHolidays(events));
  const added = enteredHolidays(events, choices).filter(
    date => date.startsWith(`${year}-`) && !known.has(date)
  ).length;
  const lines = events
    .map(event => ({
      event,
      days: holidayEventDays(event).filter(date => date.startsWith(`${year}-`)).length,
    }))
    .filter(({ days }) => days > 0)
    .map(({ event, days }) => {
      const when =
        event.from === event.to ? label(event.from) : `${label(event.from)} – ${label(event.to)}`;
      return `${event.title}, ${when}: ${days}`;
    });
  return added > 0 ? [...lines, `Added on the Hours page: ${added}`] : lines;
}
