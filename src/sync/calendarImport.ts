// Which of the Mac's calendars the Calendar page takes entries from. Chosen under Settings
// (components/calendar/CalendarImport.vue) and kept on this device: a calendar's id differs
// from Mac to Mac, and only a Mac has calendars. Time Blocking keeps its own list.
import Vue from 'vue';
import type { CalendarImport } from '~/util/calendarOverview';

const STORAGE_KEY = 'focusfrog.calendar.import';
const CHOICES: CalendarImport[] = ['all', 'birthdays', 'none'];

function saved(): Record<string, CalendarImport> {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    return Object.fromEntries(
      Object.entries(value).filter(([, choice]) => CHOICES.includes(choice as CalendarImport))
    ) as Record<string, CalendarImport>;
  } catch (error) {
    return {};
  }
}

// Reactive, so an open Calendar page follows a change at once. By calendar id; a calendar
// without a choice is taken as calendarImport (util/calendarOverview.ts) says.
export const calendarImports = Vue.observable({ choices: saved() });

export function setCalendarImport(id: string, choice: CalendarImport): void {
  calendarImports.choices = { ...calendarImports.choices, [id]: choice };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(calendarImports.choices));
  } catch (error) {
    // It then holds until the page is closed.
  }
}
