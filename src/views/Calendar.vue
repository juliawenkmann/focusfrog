<template lang="pug">
div.ov-page(:class="'ov-page--' + mode")
  header.ov-header
    div.ov-title
      h3.ov-title-text {{ title }}
      span.ov-subtitle {{ subtitle }}
    div.ov-toolbar
      b-button.ov-add(
        size="sm"
        variant="primary"
        title="Add something to the calendar: a word, a colour, a photo (N)"
        @click="openEditor()"
      )
        icon(name="plus" scale="0.75")
        span.ov-add-text Add
      b-button-group(size="sm")
        b-button(
          variant="outline-secondary"
          :title="'Previous ' + mode"
          :aria-label="'Previous ' + mode"
          @click="shift(-1)"
        )
          icon(name="chevron-left")
        b-button.ov-now(
          :variant="holdsToday ? 'primary' : 'outline-secondary'"
          :title="'Go to ' + nowHint + ' (T)'"
          @click="goToday"
        ) {{ periodLabel }}
        b-button(
          variant="outline-secondary"
          :title="'Next ' + mode"
          :aria-label="'Next ' + mode"
          @click="shift(1)"
        )
          icon(name="chevron-right")
      b-button-group(size="sm" aria-label="Calendar view")
        b-button(
          v-for="option in modeOptions"
          :key="option.value"
          :variant="mode === option.value ? 'primary' : 'outline-secondary'"
          :aria-pressed="mode === option.value ? 'true' : 'false'"
          @click="setMode(option.value)"
        ) {{ option.text }}

  div.ov-stats(v-if="statTiles.length > 0 || holidayTile" aria-label="In view")
    div.ov-stat(v-for="tile in statTiles" :key="tile.label" :class="'ov-stat--' + tile.tone")
      span.ov-stat-value {{ tile.value }}
      span.ov-stat-label {{ tile.label }}
    //- The holiday days of the whole year, from the Holiday entries: taken, to come, left.
    div.ov-stat.ov-stat--holiday(v-if="holidayTile" :title="holidayTile.title")
      span.ov-stat-label {{ holidayTile.label }}
      span.ov-stat-part(v-for="part in holidayTile.parts" :key="part.label")
        span.ov-stat-value {{ part.value }}
        span.ov-stat-label {{ part.label }}

  //- What to show. A click hides or shows one; "only" shows it alone (only the birthdays).
  div.ov-filters(role="group" aria-label="Show on the calendar")
    span.ov-filter(
      v-for="filter in filterChips"
      :key="filter.key"
      :class="{ 'ov-filter--off': filter.off }"
      :style="{ '--filter-color': filter.color }"
    )
      button.ov-filter-toggle(
        type="button"
        :aria-pressed="filter.off ? 'false' : 'true'"
        :title="(filter.off ? 'Show ' : 'Hide ') + filter.label + ' · ' + filter.hint"
        @click="toggleFilter(filter.key)"
      )
        span.ov-filter-dot(aria-hidden="true")
        span.ov-filter-label {{ filter.label }}
      button.ov-filter-only(
        type="button"
        :title="filter.alone ? 'Show everything again' : 'Show only ' + filter.label"
        :aria-label="filter.alone ? 'Show everything again' : 'Show only ' + filter.label"
        @click="onlyFilter(filter.key)"
      ) {{ filter.alone ? 'all' : 'only' }}
    button.ov-filter-reset(v-if="anyOff" type="button" @click="showAll") Show all

  p.ov-notice(v-if="deviceOnly" role="status")
    | Your own entries are kept on this device only. Sign in (the profile, top right) to keep them everywhere.

  p.ov-notice(v-if="cloudWaits" role="status")
    | Your changes are safe on this device, but the cloud is not taking them at the moment. They are sent as soon as it does.

  p.ov-notice(v-if="photoProblem" role="alert") {{ photoProblem }}
    button.ov-notice-button(type="button" @click="photoProblem = ''") OK

  //- Marking several days without dragging (on a phone): the first is picked, now the last.
  p.ov-notice.ov-notice--mark(v-if="picking" role="status")
    | Now pick the last day, starting from {{ markedFirst }}.
    button.ov-notice-button(type="button" @click="stopMarking") Cancel

  //- On a wide window the calendar reaches down to the window's edge.
  div.ov-layout(
    ref="layout"
    :class="{ 'ov-layout--fit': fitHeight > 0 }"
    :style="fitHeight > 0 ? { minHeight: fitHeight + 'px' } : null"
  )
    //- With a mouse, a drag from one day to another marks the days between.
    main.ov-main(ref="main" @pointerdown="startMarking")
      calendar-year(
        v-if="mode === 'year'"
        :months="months"
        :days="days"
        :worked="worked"
        :shade="shade"
        :calendars="calendarKeys"
        :photos="photos"
        :selected="selected"
        :marked="marked"
        :today="todayKey"
        @select="select"
        @open-month="openMonth"
        @shade="setShade"
      )
      calendar-month(
        v-else-if="mode === 'month'"
        :weeks="weeks"
        :days="days"
        :photos="photos"
        :selected="selected"
        :marked="marked"
        :today="todayKey"
        @select="select"
        @open-week="openWeek"
      )
      calendar-week(
        v-else
        :dates="dates"
        :days="days"
        :worked="worked"
        :photos="photos"
        :selected="selected"
        :marked="marked"
        :today="todayKey"
        @select="select"
        @edit="openEditor"
        @add="addOn"
        @toggle-todos="toggleTodos"
      )
    //- The week shows everything on its days itself, and takes the whole width.
    aside.ov-side(v-if="mode !== 'week'" ref="side")
      calendar-day-panel(
        :day="selectedDay"
        :today="todayKey"
        :worked="worked[selected]"
        :loaded="loaded"
        :events="events"
        :photos="photos"
        :todos-hidden="todosHidden"
        @edit="openEditor"
        @add="openEditor()"
        @mark="pickSpan"
        @toggle-todos="toggleTodos"
      )

  p.ov-hint(ref="hint")
    | {{ hint }}
    span.ov-hint-note(v-if="feedNote") {{ feedNote }}
    span.ov-hint-note(v-if="workedNote") {{ workedNote }}

  calendar-event-form(
    v-model="editorOpen"
    :event="editing"
    :date="marked ? marked.from : selected"
    :until="marked ? marked.to : selected"
    :photo-url="editing && editing.photoId ? photos[editing.photoId] || '' : ''"
    :can-photo="canPhoto"
    :saving="saving"
    :error="editorError"
    :events="events"
    @save="saveEvent"
    @save-birthdays="saveBirthdays"
    @remove="removeEvent"
  )
</template>

<script lang="ts">
import 'vue-awesome/icons/chevron-left';
import 'vue-awesome/icons/chevron-right';
import 'vue-awesome/icons/plus';
import moment from 'moment';
import { mapState } from 'pinia';
import CalendarDayPanel from '~/components/calendar/CalendarDayPanel.vue';
import CalendarEventForm from '~/components/calendar/CalendarEventForm.vue';
import CalendarMonth from '~/components/calendar/CalendarMonth.vue';
import CalendarWeek from '~/components/calendar/CalendarWeek.vue';
import CalendarYear from '~/components/calendar/CalendarYear.vue';
import { useCloudStore } from '~/stores/cloud';
import { useSettingsStore } from '~/stores/settings';
import { calendarFeedSource, fetchCalendarFeed } from '~/sync/calendarFeed';
import { checkBirthdayTodosSoon } from '~/sync/birthdayTodos';
import { calendarImports } from '~/sync/calendarImport';
import {
  addCalendarPhoto,
  calendarPhotos,
  canKeepPhotos,
  loadCalendarPhotos,
  removeCalendarPhoto,
} from '~/sync/calendarPhotos';
import { isBirthdayEvent, isBirthdayOn, ListedBirthday, newBirthdays } from '~/util/birthdays';
import { readCalendarCopy } from '~/util/calendarCopy';
import type { CalendarFeed } from '~/util/calendarEntries';
import {
  BIRTHDAY_COLOR,
  calendarFilter,
  CalendarImport,
  calendarTodos,
  carryBirthdaysHidden,
  durationLabel,
  FILTER_TODOS,
  importsFor,
  isOverviewMode,
  knownHidden,
  monthWeeks,
  MonthWeek,
  onlyFilter,
  overviewDates,
  OverviewDay,
  overviewDays,
  OverviewFilter,
  OverviewTodo,
  overviewFilters,
  OverviewMode,
  overviewStats,
  OverviewStats,
  overviewTitle,
  periodLabel,
  rangeHolds,
  shiftAnchor,
  toggleFilter,
  weekLabel,
  weekNumbersLabel,
  workedMinutes,
  yearMonths,
} from '~/util/calendarOverview';
import { addDays } from '~/util/dayStrip';
import { currentDaySums, DAY_SUMS_KEY } from '~/util/daySums';
import type { DaySum } from '~/util/daySums';
import {
  loadStoredValue,
  onStoredValueChange,
  peekStoredValue,
  saveStoredValue,
} from '~/util/focusfrogStorage';
import {
  calendarHolidays,
  countHolidays,
  enteredHolidays,
  holidayCountLines,
} from '~/util/holidayCount';
import {
  LIFE_EVENTS_KEY,
  LIFE_EVENTS_LOCAL_KEY,
  LifeEvent,
  lifeEventDays,
  lifeEventWhen,
  mergeLifeEvents,
  newLifeEventId,
  normalizeLifeEvents,
  restoreColors,
} from '~/util/lifeEvents';
import {
  creditedHolidays,
  freeDayLabel,
  holidayDays,
  HOLIDAYS_PER_YEAR,
  normalizeHolidayChoices,
} from '~/util/timeOff';
import type { HolidayDay } from '~/util/timeOff';
import { normalizeTodoProjects } from '~/util/todoProjects';
import type { TodoProject } from '~/util/todoProjects';
import { MANUAL_WORK_SERVER_KEY, normalizeManualWorkEntries } from '~/util/workDay';
import type { ManualWorkEntry } from '~/util/workDay';
import { UNIVERSITY_DATES } from '~/util/universityDates';

// What the days of the year are coloured by.
type Shade = 'events' | 'hours';
const SHADES: Shade[] = ['events', 'hours'];

const DATE_FORMAT = 'YYYY-MM-DD';
const MODE_STORAGE_KEY = 'focusfrog.calendar.view';
const SHADE_STORAGE_KEY = 'focusfrog.calendar.shade';
// What this page's filters hide (the keys of overviewFilters).
const HIDDEN_STORAGE_KEY = 'focusfrog.calendar.hidden';
// Where the choice for the todos was kept while they had no switch among the filters: read
// once, then they are one of the filters again.
const TODOS_HIDDEN_STORAGE_KEY = 'focusfrog.calendar.todosHidden';
// Kept by Time Blocking and only read here: the calendars its sidebar hides (this page
// starts with the same ones hidden).
const HIDDEN_CALENDARS_STORAGE_KEY = 'focusfrog.timeBlocks.hiddenCalendars';
// This device's copy of the own entries, and whether it holds changes that neither the cloud
// nor FocusFrog's server took (signed out on the hosted site): they are then kept, not
// replaced, when the cloud's copy arrives.
const LIFE_EVENTS_STORAGE_KEY = LIFE_EVENTS_LOCAL_KEY;
const LIFE_EVENTS_UNSENT_KEY = 'focusfrog.lifeEvents.unsent';
// Below this the calendar is not stretched to the window's edge (the page scrolls).
const MIN_FIT_HEIGHT = 380;
// The Mac's calendar entries are asked for whole (it reads two years back and ahead), and
// again now and then: what comes back every year, a birthday, can only be seen across years.
const FEED_REACH_DAYS = 800;
const FEED_REFRESH_MS = 5 * 60 * 1000;
// What arrives from the cloud is answered with a save (a dropped colour put back, what only
// this device had) at most this often, so that two open copies of the app can never write
// against each other without end: that would use up the cloud's day in an hour.
const ANSWER_EVERY_MS = 60 * 1000;

const today = () => moment().format(DATE_FORMAT);

function readPreference(key: string): string | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage.getItem(key);
  } catch (err) {
    return null;
  }
}

function writePreference(key: string, value: string) {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(key, value);
  } catch (err) {
    // Preferences are a convenience; ignore storage failures.
  }
}

function savedList(key: string): unknown[] {
  try {
    const saved = JSON.parse(readPreference(key) || '[]');
    return Array.isArray(saved) ? saved : [];
  } catch (err) {
    return [];
  }
}

const savedIds = (key: string) =>
  savedList(key).filter((id): id is string => typeof id === 'string');

// A month's or a year's hours need no minutes.
const totalLabel = (minutes: number) =>
  durationLabel(minutes >= 100 * 60 ? Math.round(minutes / 60) * 60 : minutes);

// Narrower than this, the picked day's details sit under the calendar, not beside it.
const isNarrow = () => window.matchMedia('(max-width: 991.98px)').matches;

// What the form for an own entry hands over.
interface EventDraft {
  id: string;
  title: string;
  // '' keeps the colour of an entry from before colours.
  color: string;
  from: string;
  to: string;
  notes: string;
  file: File | null;
  removePhoto: boolean;
}

// Days in a row, both included.
interface DaySpan {
  from: string;
  to: string;
}

const spanOf = (a: string, b: string): DaySpan =>
  a <= b ? { from: a, to: b } : { from: b, to: a };

const sameEvents = (a: LifeEvent[], b: LifeEvent[]) => JSON.stringify(a) === JSON.stringify(b);

function initialMode(): OverviewMode {
  const saved = readPreference(MODE_STORAGE_KEY);
  return isOverviewMode(saved) ? saved : 'month';
}

function initialShade(): Shade {
  const saved = readPreference(SHADE_STORAGE_KEY) as Shade;
  return SHADES.includes(saved) ? saved : 'events';
}

// The saved filters; the first time, the calendars Time Blocking hides. (Time blocks once
// had a switch here; they are no longer on this page.)
function initialHidden(): string[] {
  const hidden =
    readPreference(HIDDEN_STORAGE_KEY) !== null
      ? savedIds(HIDDEN_STORAGE_KEY).filter(key => key !== 'blocks')
      : savedIds(HIDDEN_CALENDARS_STORAGE_KEY).map(calendarFilter);
  const todos = readPreference(TODOS_HIDDEN_STORAGE_KEY);
  if (!todos) return hidden;
  const others = hidden.filter(key => key !== FILTER_TODOS);
  return todos === '1' ? [...others, FILTER_TODOS] : others;
}

export default {
  name: 'Calendar',
  components: {
    CalendarDayPanel,
    CalendarEventForm,
    CalendarMonth,
    CalendarWeek,
    CalendarYear,
  },
  data() {
    return {
      mode: initialMode() as OverviewMode,
      shade: initialShade(),
      // The day picked; the week, month or year in view is the one around it.
      selected: today(),
      todayKey: today(),
      todayTimer: 0,
      // Everything below is only read here: Todos and Hours keep it.
      todos: [] as OverviewTodo[],
      projects: [] as TodoProject[],
      daySums: {} as Record<string, DaySum>,
      manualWork: [] as ManualWorkEntry[],
      loaded: false,
      // The owner's own entries (holidays, day trips), which this page keeps itself, and the
      // form that adds or changes one.
      events: [] as LifeEvent[],
      deviceOnly: false,
      editorOpen: false,
      editing: null as LifeEvent | null,
      editorError: '',
      saving: false,
      canPhoto: false,
      lastAnswer: 0,
      answerTimer: 0,
      // The Mac's calendar entries (null: none here, as on a phone).
      feed: null as CalendarFeed | null,
      // The copy of them in the owner's cloud, for where there are none.
      copied: null as ReturnType<typeof readCalendarCopy>,
      feedRequest: 0,
      feedTimer: 0,
      // What the filters hide.
      hidden: initialHidden(),
      // Days marked for a new entry, by dragging across them or by picking the first and the
      // last; `markFrom` is where a drag began.
      marked: null as DaySpan | null,
      markFrom: '',
      picking: false,
      // A photo the cloud refused after its entry was saved.
      photoProblem: '',
      // The height that brings the calendar down to the window's edge (0: not stretched).
      fitHeight: 0,
      modeOptions: [
        { value: 'year', text: 'Year' },
        { value: 'month', text: 'Month' },
        { value: 'week', text: 'Week' },
      ],
    };
  },
  computed: {
    ...mapState(useSettingsStore, ['holidayData', 'startOfDay']),
    dates(): string[] {
      return overviewDates(this.mode, this.selected);
    },
    weeks(): MonthWeek[] {
      return monthWeeks(this.selected);
    },
    months(): string[] {
      return yearMonths(this.selected);
    },
    holidayList(): HolidayDay[] {
      return holidayDays({
        days: this.daySums,
        manualEntries: this.manualWork,
        choices: normalizeHolidayChoices(this.holidayData),
        calendar: calendarHolidays(this.events),
        todayKey: this.todayKey,
        startOfDay: this.startOfDay,
      });
    },
    days(): Record<string, OverviewDay> {
      return overviewDays(this.dates, {
        events: this.events,
        university: UNIVERSITY_DATES,
        todos: this.todos,
        projects: this.projects,
        entries: this.shownFeed ? this.shownFeed.events : [],
        calendars: this.shownFeed ? this.shownFeed.calendars : [],
        imports: this.imports,
        hidden: this.hidden,
        holidays: new Set(
          (this.holidayList as HolidayDay[])
            .filter(each => each.counted && each.source !== 'calendar')
            .map(each => each.date)
        ),
        todayKey: this.todayKey,
        startOfDay: this.startOfDay,
      });
    },
    // The heading of a day's todos is the Todos switch once more.
    todosHidden(): boolean {
      return (this.hidden as string[]).includes(FILTER_TODOS);
    },
    cloudWaits(): boolean {
      return useCloudStore().status === 'waiting';
    },
    anyOff(): boolean {
      return (this.filterChips as { off: boolean }[]).some(chip => chip.off);
    },
    markedFirst(): string {
      return this.marked ? moment(this.marked.from, DATE_FORMAT).format('ddd, MMM D') : '';
    },
    // The photos of the own entries that have arrived: a url for each photo id.
    photos(): Record<string, string> {
      return calendarPhotos.urls;
    },
    photoIds(): string[] {
      return (this.events as LifeEvent[]).map(event => event.photoId).filter(Boolean);
    },
    shownFeed(): CalendarFeed | null {
      return this.feed || (this.copied ? this.copied.feed : null);
    },
    imports(): Record<string, CalendarImport> {
      if (!this.feed && this.copied) return this.copied.imports;
      return importsFor(
        this.shownFeed ? this.shownFeed.calendars : [],
        calendarImports.choices,
        useCloudStore().email
      );
    },
    filters(): OverviewFilter[] {
      return overviewFilters(
        this.shownFeed ? this.shownFeed.calendars : [],
        this.imports,
        this.events,
        UNIVERSITY_DATES
      );
    },
    // The imported calendars and their colours, for the year's key.
    calendarKeys(): { label: string; color: string }[] {
      return (this.filters as OverviewFilter[])
        .filter(filter => filter.key.startsWith('calendar:'))
        .map(({ label, color }) => ({ label, color }));
    },
    // The switches: which are off, and which one is shown alone.
    filterChips() {
      const filters = this.filters as OverviewFilter[];
      const hidden = this.hidden as string[];
      return filters.map(filter => ({
        ...filter,
        off: hidden.includes(filter.key),
        alone:
          !hidden.includes(filter.key) &&
          filters.every(other => other.key === filter.key || hidden.includes(other.key)),
      }));
    },
    // Hours worked per day, counted as on the Hours page.
    worked(): Record<string, number> {
      const credited = creditedHolidays(this.holidayList);
      return workedMinutes({
        dates: this.dates,
        tracked: this.daySums,
        manual: this.manualWork,
        todayKey: this.todayKey,
        startOfDay: this.startOfDay,
        isFreeDay: date => Boolean(freeDayLabel(date, credited)),
      });
    },
    selectedDay(): OverviewDay {
      return this.days[this.selected];
    },
    // The days that belong to the range itself (a month also shows days of its neighbours).
    ownDays(): OverviewDay[] {
      return (this.dates as string[])
        .filter(date => rangeHolds(this.mode, this.selected, date))
        .map(date => this.days[date]);
    },
    stats(): OverviewStats {
      return overviewStats(this.ownDays);
    },
    statTiles() {
      const stats = this.stats as OverviewStats;
      const workedTotal = (this.ownDays as OverviewDay[]).reduce(
        (total, each) => total + (this.worked[each.date] || 0),
        0
      );
      // What is there to say about these days: own entries, birthdays and days off first, then
      // what is due and what was done. Nothing is said about what is not there.
      const count = (n: number, one: string, many: string, tone: string) =>
        n > 0 ? [{ label: n === 1 ? one : many, value: String(n), tone }] : [];
      const tiles = [
        ...count(stats.own, 'Own entry', 'Own entries', 'life'),
        ...count(stats.birthdays, 'Birthday', 'Birthdays', 'birthday'),
        ...count(stats.daysOff, 'Day off', 'Days off', 'off'),
        ...count(stats.events, 'Calendar entry', 'Calendar entries', 'event'),
        ...count(stats.todos, 'Todo due', 'Todos due', 'todo'),
        ...count(stats.done, 'Todo done', 'Todos done', 'todo'),
        ...(workedTotal > 0
          ? [{ label: 'Worked', value: totalLabel(workedTotal), tone: 'work' }]
          : []),
      ];
      return tiles;
    },
    // The holiday days of the year in view, whatever part of it is shown. Nothing for a year
    // gone by without any.
    holidayTile() {
      const year = (this.selected as string).slice(0, 4);
      const now = (this.todayKey as string).slice(0, 4);
      const choices = normalizeHolidayChoices(this.holidayData);
      const dates = enteredHolidays(this.events, choices);
      const { taken, toCome, left } = countHolidays(dates, year, this.todayKey);
      if (year < now && taken === 0) return null;
      const lines = holidayCountLines(this.events, choices, year);
      // Weekdays that only look like holidays (hardly any work): marked as such in the
      // calendar, but not counted, since they were not entered.
      const entered = new Set(dates);
      const seen = (this.holidayList as HolidayDay[]).filter(
        each => each.counted && each.date.startsWith(`${year}-`) && !entered.has(each.date)
      ).length;
      return {
        label: `Holiday days ${year}`,
        parts: [
          ...(year <= now ? [{ value: taken, label: 'taken' }] : []),
          ...(year >= now ? [{ value: toCome, label: 'to come' }] : []),
          left < 0
            ? { value: -left, label: `over ${HOLIDAYS_PER_YEAR}` }
            : { value: left, label: `of ${HOLIDAYS_PER_YEAR} left` },
          ...(seen > 0 ? [{ value: seen, label: 'not entered' }] : []),
        ],
        title: [
          'Counted from your Holiday entries. Weekends and Feiertage cost none.',
          ...lines,
          ...(seen > 0
            ? [`Not entered, so not counted: ${seen} weekdays with under 1 hour of work`]
            : []),
        ].join('\n'),
      };
    },
    title(): string {
      return overviewTitle(this.mode, this.selected);
    },
    subtitle(): string {
      const marked = this.marked as DaySpan | null;
      if (marked && marked.from !== marked.to) {
        return `${lifeEventWhen(marked)} · ${lifeEventDays(marked)} days`;
      }
      if (this.mode === 'week') return weekLabel(this.selected);
      if (this.mode === 'month') {
        return weekNumbersLabel((this.weeks as MonthWeek[]).map(week => week.week));
      }
      return this.holdsToday
        ? `Day ${moment(this.todayKey, DATE_FORMAT).dayOfYear()} of ${this.dates.length}`
        : `${this.dates.length} days`;
    },
    holdsToday(): boolean {
      return rangeHolds(this.mode, this.selected, this.todayKey);
    },
    // Between the arrows: the year, month or week in view. A click goes back to now.
    periodLabel(): string {
      return periodLabel(this.mode, this.selected);
    },
    nowHint(): string {
      const now = moment(this.todayKey, DATE_FORMAT);
      if (this.mode === 'year') return `this year, ${now.format('YYYY')}`;
      return this.mode === 'month' ? `this month, ${now.format('MMMM YYYY')}` : 'this week';
    },
    hint(): string {
      const keys = `← → to browse, T for this ${this.mode}, Y M W to switch, N for a new entry`;
      if (this.mode === 'week') return `Drag across days to mark a timespan · ${keys}`;
      const zoom =
        this.mode === 'year' ? 'a month’s name to open it' : 'a week number to open that week';
      return `Click a day to see what is on it, drag across days to mark a timespan, ${zoom} · ${keys}`;
    },
    // Hours are known per day only since the Mac began to keep day sums: say so when the
    // view starts before that, or its total would look too small.
    workedNote(): string {
      const since = Object.keys(this.daySums).sort()[0];
      const first = (this.dates as string[])[0];
      if (!since || first >= since || first > this.todayKey) return '';
      return `Hours worked are counted per day since ${moment(since, DATE_FORMAT).format(
        'MMM D, YYYY'
      )}`;
    },
    // The Mac reads its calendars two years back and ahead: say so when the view goes further.
    feedNote(): string {
      const feed = this.feed as CalendarFeed | null;
      if (!feed || feed.status !== 'granted' || !feed.from || !feed.to) return '';
      const dates = this.dates as string[];
      if (dates[0] >= feed.from && dates[dates.length - 1] <= feed.to) return '';
      const label = (date: string) => moment(date, DATE_FORMAT).format('MMM D, YYYY');
      return `Your Mac’s calendars are read from ${label(feed.from)} to ${label(feed.to)}`;
    },
  },
  watch: {
    photoIds(ids: string[]) {
      loadCalendarPhotos(ids);
    },
    // The marked days belong to the form: closed, saved or not, they are let go.
    editorOpen(isOpen: boolean) {
      if (!isOpen) this.marked = null;
    },
  },
  mounted() {
    // The choice for the todos moved in with the other filters (initialHidden).
    if (readPreference(TODOS_HIDDEN_STORAGE_KEY)) {
      this.setHidden(this.hidden);
      writePreference(TODOS_HIDDEN_STORAGE_KEY, '');
    }
    void this.loadSources();
    for (const key of ['todos', 'todoProjects', DAY_SUMS_KEY, MANUAL_WORK_SERVER_KEY] as const) {
      this.$once(
        'hook:beforeDestroy',
        onStoredValueChange(key, () => void this.loadSources())
      );
    }
    void this.loadEvents();
    this.$once(
      'hook:beforeDestroy',
      // Added or changed on another device (or the first copy after signing in).
      onStoredValueChange(LIFE_EVENTS_KEY, value => this.applyEvents(value, true))
    );
    void this.loadCopy();
    this.$once(
      'hook:beforeDestroy',
      onStoredValueChange('calendarCopy', () => void this.loadCopy())
    );
    void this.loadFeed();
    this.feedTimer = window.setInterval(() => void this.loadFeed(), FEED_REFRESH_MS);
    this.todayTimer = window.setInterval(() => {
      this.todayKey = today();
    }, 60 * 1000);
    window.addEventListener('focus', this.refresh);
    window.addEventListener('keydown', this.handleKeydown);
    window.addEventListener('resize', this.fitToWindow);
    this.$nextTick(() => this.fitToWindow());
  },
  // What is above the calendar can wrap onto more lines (the numbers, the filters): the
  // room left for it is measured again. It only changes when that room did.
  updated() {
    this.fitToWindow();
  },
  beforeDestroy() {
    if (this.feedTimer) window.clearInterval(this.feedTimer);
    if (this.todayTimer) window.clearInterval(this.todayTimer);
    if (this.answerTimer) window.clearTimeout(this.answerTimer);
    this.stopMarking();
    window.removeEventListener('focus', this.refresh);
    window.removeEventListener('keydown', this.handleKeydown);
    window.removeEventListener('resize', this.fitToWindow);
  },
  methods: {
    async loadSources() {
      const [todos, projects, daySums, manualWork] = await Promise.all([
        peekStoredValue('todos'),
        peekStoredValue('todoProjects'),
        peekStoredValue(DAY_SUMS_KEY),
        peekStoredValue(MANUAL_WORK_SERVER_KEY),
      ]);
      this.todos = calendarTodos(todos.value);
      this.projects = normalizeTodoProjects(projects.value);
      this.daySums = currentDaySums(daySums.value);
      this.manualWork = normalizeManualWorkEntries(manualWork.value);
      this.loaded = true;
    },
    async loadEvents() {
      const stored = await loadStoredValue(LIFE_EVENTS_KEY);
      this.applyEvents(stored.value, stored.fromCloud);
    },
    // The cloud's copy replaces this device's, so that an entry deleted elsewhere does not
    // come back. Without the cloud, or while this device holds changes nothing took, the two
    // are put together and nothing is dropped.
    applyEvents(value: unknown, fromCloud: boolean) {
      const local = normalizeLifeEvents(savedList(LIFE_EVENTS_STORAGE_KEY));
      const read = normalizeLifeEvents(value);
      // A copy of the app from before colours (a phone that has not updated yet) saves the
      // entries back without them: what this device still knows is put back.
      const stored = fromCloud ? restoreColors(read, local) : read;
      const unsent = readPreference(LIFE_EVENTS_UNSENT_KEY) === '1';
      const events = fromCloud && !unsent ? stored : mergeLifeEvents(local, stored);
      if (!sameEvents(events, this.events)) this.events = events;
      writePreference(LIFE_EVENTS_STORAGE_KEY, JSON.stringify(events));
      if (sameEvents(events, read)) {
        // Nothing to add to what was read. On the Mac, FocusFrog's server keeps a copy of what
        // the cloud has: handed on exactly as it came, which the cloud is not sent again.
        if (fromCloud) {
          void saveStoredValue(LIFE_EVENTS_KEY, value);
          writePreference(LIFE_EVENTS_UNSENT_KEY, '');
          this.deviceOnly = false;
        }
        return;
      }
      // Colours put back, or what only this device had.
      if (fromCloud) this.answerCloud();
      else void this.saveEvents();
    },
    answerCloud() {
      if (this.answerTimer) return;
      const wait = this.lastAnswer + ANSWER_EVERY_MS - Date.now();
      if (wait > 0) {
        this.answerTimer = window.setTimeout(() => {
          this.answerTimer = 0;
          this.answerCloud();
        }, wait);
        return;
      }
      this.lastAnswer = Date.now();
      void this.saveEvents();
    },
    // Resolves to whether the cloud or FocusFrog's server took the entries.
    async saveEvents(): Promise<boolean> {
      writePreference(LIFE_EVENTS_STORAGE_KEY, JSON.stringify(this.events));
      const kept = await saveStoredValue(LIFE_EVENTS_KEY, this.events);
      writePreference(LIFE_EVENTS_UNSENT_KEY, kept ? '' : '1');
      checkBirthdayTodosSoon();
      this.deviceOnly = !kept && this.events.length > 0;
      return kept;
    },
    // From a day of the week: a new entry on that day.
    addOn(date: string) {
      this.selected = date;
      this.openEditor();
    },
    // Opens the form: for the entry with this id, or for a new one on the picked day.
    openEditor(id = '') {
      const known = (this.events as LifeEvent[]).find(event => event.id === id) || null;
      if (id && !known) return;
      this.editing = known;
      this.editorError = '';
      this.canPhoto = canKeepPhotos();
      this.editorOpen = true;
    },
    // The photo is handed over first, so the cloud gets it before the entry that names it;
    // neither is waited for: both show here at once and are sent behind the closed form.
    async saveEvent(draft: EventDraft) {
      if (this.saving) return;
      this.saving = true;
      this.editorError = '';
      try {
        const known = (this.events as LifeEvent[]).find(event => event.id === draft.id);
        const before = known ? known.photoId : '';
        const added = draft.file ? await addCalendarPhoto(draft.file) : null;
        const photoId = added ? added.id : draft.removePhoto ? '' : before;
        const now = new Date().toISOString();
        const event: LifeEvent = {
          // Whatever else the entry holds stays with it.
          ...(known || {}),
          id: known ? known.id : newLifeEventId(),
          title: draft.title,
          kind: known ? known.kind : 'event',
          color: draft.color,
          from: draft.from,
          to: draft.to,
          photoId,
          notes: draft.notes,
          createdAt: known ? known.createdAt : now,
          updatedAt: now,
        };
        this.events = normalizeLifeEvents([
          ...(this.events as LifeEvent[]).filter(each => each.id !== event.id),
          event,
        ]);
        await this.saveEvents();
        if (added) {
          // The photo it replaces goes once the new one is safely there.
          added.stored.then(
            () => before && removeCalendarPhoto(before),
            () => this.dropPhoto(event.id, added.id, before)
          );
        } else if (before && !photoId) void removeCalendarPhoto(before);
        this.editorOpen = false;
        // The calendar goes to the entry, unless the picked day is one of its days.
        const onIt = isBirthdayEvent(event)
          ? isBirthdayOn(event, this.selected)
          : this.selected >= event.from && this.selected <= event.to;
        if (!onIt) this.selected = event.from;
      } catch (error) {
        this.editorError =
          error instanceof Error ? error.message : 'FocusFrog could not save this entry.';
      } finally {
        this.saving = false;
      }
    },
    // Many birthdays at once, from a list. Those that are there already stay as they are.
    async saveBirthdays(listed: ListedBirthday[]) {
      if (this.saving) return;
      this.saving = true;
      try {
        const now = new Date().toISOString();
        const year = this.selected.slice(0, 4);
        const added = newBirthdays(listed, this.events).map(each => {
          // 29 February needs a year that has it.
          const date = moment(`${year}-${each.day}`, DATE_FORMAT, true).isValid()
            ? `${year}-${each.day}`
            : `2028-${each.day}`;
          return {
            id: newLifeEventId(),
            title: each.name,
            kind: 'event',
            color: BIRTHDAY_COLOR,
            from: date,
            to: date,
            photoId: '',
            notes: '',
            createdAt: now,
            updatedAt: now,
          };
        });
        this.events = normalizeLifeEvents([...this.events, ...added]);
        await this.saveEvents();
        this.editorOpen = false;
      } finally {
        this.saving = false;
      }
    },
    // The cloud refused a photo: its entry goes back to the one before it (or to none), rather
    // than naming a photo that is nowhere.
    async dropPhoto(eventId: string, photoId: string, before: string) {
      void removeCalendarPhoto(photoId);
      if (this._isDestroyed) return;
      const known = (this.events as LifeEvent[]).find(event => event.id === eventId);
      if (!known || known.photoId !== photoId) return;
      this.photoProblem = `The photo of “${known.title}” could not be kept. The entry itself is saved.`;
      this.events = normalizeLifeEvents([
        ...(this.events as LifeEvent[]).filter(event => event.id !== eventId),
        { ...known, photoId: before, updatedAt: new Date().toISOString() },
      ]);
      await this.saveEvents();
    },
    async removeEvent(id: string) {
      const known = (this.events as LifeEvent[]).find(event => event.id === id);
      if (!known || this.saving) return;
      this.saving = true;
      try {
        this.events = (this.events as LifeEvent[]).filter(event => event.id !== id);
        await this.saveEvents();
        if (known.photoId) void removeCalendarPhoto(known.photoId);
        this.editorOpen = false;
      } finally {
        this.saving = false;
      }
    },
    async loadCopy() {
      this.copied = readCalendarCopy((await peekStoredValue('calendarCopy')).value);
    },
    // Asked for when the page opens, now and then, and when the window comes back.
    async loadFeed() {
      if (!calendarFeedSource()) return;
      const request = ++this.feedRequest;
      const feed = await fetchCalendarFeed(
        addDays(this.todayKey, -FEED_REACH_DAYS),
        addDays(this.todayKey, FEED_REACH_DAYS)
      );
      // A newer request is on its way, or the server was not reached: the last entries stay.
      if (request !== this.feedRequest || !feed) return;
      this.feed = feed;
      // A calendar that is gone from the Mac needs no hidden switch any more, and the
      // calendars of birthdays share one now.
      const known = knownHidden(
        carryBirthdaysHidden(this.hidden, feed.calendars),
        this.filters,
        feed.status === 'granted'
      );
      if (JSON.stringify(known) !== JSON.stringify(this.hidden)) this.setHidden(known);
    },
    refresh() {
      this.todayKey = today();
      void this.loadSources();
      void this.loadFeed();
      // A photo that could not be read before (offline, not signed in yet) is asked for again.
      loadCalendarPhotos(this.photoIds);
    },
    setHidden(hidden: string[]) {
      this.hidden = hidden;
      writePreference(HIDDEN_STORAGE_KEY, JSON.stringify(hidden));
    },
    toggleFilter(key: string) {
      this.setHidden(toggleFilter(this.hidden, key));
    },
    onlyFilter(key: string) {
      this.setHidden(onlyFilter(this.hidden, key, this.filters));
    },
    showAll() {
      this.setHidden([]);
    },
    toggleTodos() {
      this.toggleFilter(FILTER_TODOS);
    },
    // The day under a point of the calendar, '' for none.
    dayAt(element: Element | null): string {
      const main = this.$refs.main as HTMLElement | undefined;
      const day = element ? (element.closest('[data-date]') as HTMLElement | null) : null;
      return (day && main && main.contains(day) && day.dataset.date) || '';
    },
    // A finger scrolls the page: it marks days with pickSpan instead.
    startMarking(event: PointerEvent) {
      if (event.button !== 0 || event.pointerType === 'touch' || this.picking) return;
      this.markFrom = this.dayAt(event.target as Element);
      if (!this.markFrom) return;
      window.addEventListener('pointermove', this.moveMarking);
      window.addEventListener('pointerup', this.endMarking);
      window.addEventListener('pointercancel', this.stopMarking);
    },
    moveMarking(event: PointerEvent) {
      const date = this.dayAt(document.elementFromPoint(event.clientX, event.clientY));
      // Still on the first day it is a click, not a drag.
      if (!date || (date === this.markFrom && !this.marked)) return;
      const span = spanOf(this.markFrom, date);
      if (this.marked && this.marked.from === span.from && this.marked.to === span.to) return;
      this.marked = span;
      window.getSelection()?.removeAllRanges();
    },
    endMarking() {
      const marked = this.marked as DaySpan | null;
      this.stopMarking();
      if (!marked || marked.from === marked.to) return;
      this.marked = marked;
      this.openEditor();
    },
    stopMarking() {
      window.removeEventListener('pointermove', this.moveMarking);
      window.removeEventListener('pointerup', this.endMarking);
      window.removeEventListener('pointercancel', this.stopMarking);
      this.markFrom = '';
      this.picking = false;
      this.marked = null;
    },
    // Without dragging: from the picked day to the next one that is picked.
    pickSpan() {
      this.marked = { from: this.selected, to: this.selected };
      this.picking = true;
      if (isNarrow()) {
        this.$nextTick(() =>
          (this.$refs.main as HTMLElement | undefined)?.scrollIntoView({ block: 'center' })
        );
      }
    },
    // The height that takes the calendar down to the window's edge: the window, less what is
    // above the calendar and what the page keeps under it (the hint, paddings, margins).
    fitToWindow() {
      const layout = this.$refs.layout as HTMLElement | undefined;
      let height = 0;
      if (layout && !isNarrow()) {
        const hint = this.$refs.hint as HTMLElement | undefined;
        let below = hint
          ? hint.offsetHeight + (parseFloat(getComputedStyle(hint).marginTop) || 0)
          : 0;
        for (let node = layout.parentElement; node; node = node.parentElement) {
          const style = getComputedStyle(node);
          below +=
            (parseFloat(style.paddingBottom) || 0) +
            (parseFloat(style.borderBottomWidth) || 0) +
            (parseFloat(style.marginBottom) || 0);
        }
        const layoutTop = layout.getBoundingClientRect().top + window.scrollY;
        height = Math.floor(window.innerHeight - layoutTop - below);
      }
      const fitted = height >= MIN_FIT_HEIGHT ? height : 0;
      if (fitted !== this.fitHeight) this.fitHeight = fitted;
    },
    select(date: string) {
      if (this.picking && this.marked) {
        this.picking = false;
        this.marked = spanOf(this.marked.from, date);
        this.openEditor();
        return;
      }
      this.selected = date;
      if (!isNarrow()) return;
      // The details are under the calendar: far away in a year, so its days open their
      // month; in a month they are brought into view.
      if (this.mode === 'year') this.setMode('month');
      else if (this.mode === 'month') {
        this.$nextTick(() =>
          (this.$refs.side as HTMLElement | undefined)?.scrollIntoView({
            behavior: 'smooth',
            block: 'nearest',
          })
        );
      }
    },
    shift(steps: number) {
      this.selected = shiftAnchor(this.mode, this.selected, steps);
    },
    goToday() {
      this.todayKey = today();
      this.selected = this.todayKey;
    },
    setMode(mode: OverviewMode) {
      this.mode = mode;
      writePreference(MODE_STORAGE_KEY, mode);
    },
    setShade(shade: Shade) {
      this.shade = shade;
      writePreference(SHADE_STORAGE_KEY, shade);
    },
    // From the year: the month, on the picked day when it is in it.
    openMonth(date: string) {
      if (!rangeHolds('month', date, this.selected)) this.selected = date;
      this.setMode('month');
    },
    openWeek(date: string) {
      if (!rangeHolds('week', date, this.selected)) this.selected = date;
      this.setMode('week');
    },
    handleKeydown(event: KeyboardEvent) {
      // The form is open: its keys are its own.
      if (this.editorOpen) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
      ) {
        return;
      }
      const modes: Record<string, OverviewMode> = { y: 'year', m: 'month', w: 'week' };
      const key = event.key.toLowerCase();
      if (key === 'escape' && (this.markFrom || this.picking)) this.stopMarking();
      else if (key === 'arrowleft') this.shift(-1);
      else if (key === 'arrowright') this.shift(1);
      else if (key === 't') this.goToday();
      else if (key === 'n') this.openEditor();
      else if (modes[key]) this.setMode(modes[key]);
      else return;
      event.preventDefault();
    },
  },
};
</script>

<style lang="scss" scoped>
// The page's colours, as variables the views below it use too (components/calendar). The
// bright style is the default; the other three follow. Text colours are !important because
// dark.css sets one for every div, span and button.
.ov-page {
  --ov-ink: #0f172a;
  --ov-soft: #334155;
  --ov-muted: #5b6b82;
  --ov-faint: #94a3b8;
  --ov-panel: rgba(255, 255, 255, 0.94);
  --ov-panel-solid: #ffffff;
  --ov-panel-quiet: rgba(248, 250, 252, 0.94);
  --ov-panel-line: rgba(148, 163, 184, 0.35);
  --ov-shadow: 0 12px 28px rgba(15, 23, 42, 0.06);
  --ov-blur: none;
  --ov-well: #f1f5f9;
  --ov-quiet: rgba(241, 245, 249, 0.65);
  --ov-line: rgba(148, 163, 184, 0.28);
  --ov-hover: rgba(16, 185, 129, 0.1);
  --ov-accent: #059669;
  --ov-accent-ink: #047857;
  --ov-accent-soft: rgba(16, 185, 129, 0.12);
  --ov-today: #ec4899;
  --ov-today-ink: #be185d;
  --ov-off: #b45309;
  --ov-off-soft: rgba(245, 158, 11, 0.14);
  --ov-todo: #7c3aed;
  // The owner's own entries (each has its own colour; this one stands for them all).
  --ov-life: #039be5;
  --ov-birthday: #8e24aa;
  // Text on the accent colour.
  --ov-accent-on: #ffffff;
  // Time that was worked is green (as on the Hours page).
  --ov-work: #059669;
  --ov-work-ink: #047857;
  --ov-work-1: #d1fae5;
  --ov-work-2: #6ee7b7;
  --ov-work-3: #047857;
  --ov-work-4: #064e3b;
  // The day numbers on the two fullest shades.
  --ov-heat-ink-3: #ffffff;
  --ov-heat-ink-4: #ffffff;
  // How much of its own colour a block, entry or todo gets, and on what.
  --ov-tint: 15%;
  --ov-tint-low: 7%;
  // How much of its calendar's colour a day of the year takes from an all-day entry.
  --ov-event-tint: 42%;
  --ov-tint-base: #ffffff;

  padding: 0.9rem 1.4rem 1rem;
}

html[data-dashboard-theme='flower'] .ov-page {
  --ov-ink: #0b1f35;
  --ov-soft: #1e3a5c;
  --ov-muted: #3f5573;
  --ov-faint: #71819b;
  --ov-panel: var(--ff-glass-item, rgba(255, 253, 245, 0.9));
  --ov-panel-solid: #fffdf5;
  --ov-panel-quiet: var(--ff-glass-panel, rgba(255, 253, 245, 0.8));
  --ov-panel-line: var(--ff-glass-edge, rgba(30, 64, 110, 0.24));
  --ov-shadow: 0 10px 26px rgba(15, 23, 42, 0.08);
  --ov-well: rgba(255, 255, 255, 0.62);
  --ov-quiet: rgba(30, 64, 110, 0.05);
  --ov-line: rgba(30, 64, 110, 0.16);
  --ov-tint-base: #fffdf5;
}

html[data-dashboard-theme='contrast'] .ov-page {
  --ov-ink: #f8fafc;
  --ov-soft: #e2e8f0;
  --ov-muted: #cbd5e1;
  --ov-faint: #8493a8;
  --ov-panel: #111827;
  --ov-panel-solid: #111827;
  --ov-panel-quiet: #0d1424;
  --ov-panel-line: rgba(148, 163, 184, 0.34);
  --ov-shadow: 0 12px 28px rgba(0, 0, 0, 0.28);
  --ov-well: #1e293b;
  --ov-quiet: rgba(2, 6, 23, 0.4);
  --ov-line: rgba(148, 163, 184, 0.22);
  --ov-hover: rgba(52, 211, 153, 0.14);
  --ov-accent: #34d399;
  --ov-accent-ink: #6ee7b7;
  --ov-accent-soft: rgba(52, 211, 153, 0.16);
  --ov-accent-on: #052e1b;
  --ov-today-ink: #f9a8d4;
  --ov-off: #fbbf24;
  --ov-off-soft: rgba(245, 158, 11, 0.18);
  --ov-todo: #c4b5fd;
  --ov-birthday: #ce93d8;
  --ov-work: #34d399;
  --ov-work-ink: #6ee7b7;
  --ov-work-1: #12302b;
  --ov-work-2: #14503f;
  --ov-work-3: #0a7c5c;
  --ov-work-4: #34d399;
  --ov-heat-ink-4: #0b1220;
  --ov-tint: 32%;
  --ov-tint-low: 18%;
  --ov-event-tint: 55%;
  --ov-tint-base: #0f172a;
}

// Black flower: the dark colours, on smoked glass over the picture (static/dark.css).
html[data-dashboard-theme='contrast'].ff-black-flower .ov-page {
  --ov-panel: var(--ff-smoke-panel, rgba(14, 21, 31, 0.74));
  --ov-panel-solid: #0e151f;
  --ov-panel-quiet: var(--ff-smoke-panel, rgba(14, 21, 31, 0.74));
  --ov-panel-line: var(--ff-smoke-edge, rgba(148, 163, 184, 0.26));
  --ov-blur: blur(14px) saturate(1.2);
  --ov-well: rgba(148, 163, 184, 0.16);
  --ov-tint-base: #0e151f;
}

.ov-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.6rem 0.9rem;
  margin-bottom: 0.7rem;
}

.ov-title {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.1rem 0.75rem;
}

.ov-title-text {
  margin: 0;
  color: var(--ov-ink) !important;
  font-size: 1.6rem;
  font-weight: 800;
  letter-spacing: -0.01em;
}

.ov-subtitle {
  color: var(--ov-muted) !important;
  font-size: 0.88rem;
  font-weight: 650;
}

.ov-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}

// Adds an own entry: the one thing to do here, so it has the page's own colour.
.ov-add.btn {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  border-color: var(--ov-accent);
  background: var(--ov-accent);
  color: var(--ov-accent-on) !important;
  font-weight: 750;
}

.ov-add.btn:hover,
.ov-add.btn:focus-visible {
  border-color: var(--ov-accent-ink);
  background: var(--ov-accent-ink);
}

.ov-add-text {
  color: inherit !important;
}

// Wide enough for every period of a view, so the arrows stay where they are.
.ov-now.btn {
  min-width: 6rem;
  font-variant-numeric: tabular-nums;
}

.ov-page--year .ov-now.btn {
  min-width: 4rem;
}

.ov-page--week .ov-now.btn {
  min-width: 8rem;
}

// What the days in view add up to.
.ov-stats {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
  margin-bottom: 0.85rem;
}

.ov-stat {
  display: inline-flex;
  align-items: baseline;
  gap: 0.4rem;
  padding: 0.32rem 0.75rem 0.32rem 0.6rem;
  border: 1px solid var(--ov-panel-line);
  border-radius: 999px;
  background: var(--ov-panel);
  backdrop-filter: var(--ov-blur);
}

.ov-stat::before {
  align-self: center;
  width: 0.5rem;
  height: 0.5rem;
  border-radius: 999px;
  background: var(--stat-color, var(--ov-faint));
  content: '';
}

.ov-stat--birthday {
  --stat-color: var(--ov-birthday);
}

.ov-stat--work {
  --stat-color: var(--ov-work);
}

.ov-stat--todo {
  --stat-color: var(--ov-todo);
}

.ov-stat--off {
  --stat-color: var(--ov-off);
}

.ov-stat--life,
.ov-stat--holiday {
  --stat-color: var(--ov-life);
}

// Several numbers in one tile: on a phone it breaks between them, not within one.
.ov-stat--holiday {
  flex-wrap: wrap;
  gap: 0.1rem 0.55rem;
  border-radius: 1.1rem;
}

.ov-stat-part {
  display: inline-flex;
  align-items: baseline;
  gap: 0.25rem;
  white-space: nowrap;
}

.ov-stat-value {
  color: var(--ov-ink) !important;
  font-size: 0.95rem;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}

.ov-stat-label {
  color: var(--ov-muted) !important;
  font-size: 0.76rem;
  font-weight: 700;
}

// The switches for what the calendar shows.
.ov-filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35rem;
  margin-bottom: 0.85rem;
}

.ov-filter {
  display: inline-flex;
  align-items: stretch;
  overflow: hidden;
  border: 1px solid color-mix(in srgb, var(--filter-color) 45%, var(--ov-panel-line));
  border-radius: 999px;
  background: color-mix(in srgb, var(--filter-color) var(--ov-tint), var(--ov-tint-base));
}

.ov-filter-toggle,
.ov-filter-only,
.ov-filter-reset {
  border: 0;
  background: transparent;
  font-size: 0.76rem;
  font-weight: 750;
  cursor: pointer;
}

.ov-filter-toggle {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.24rem 0.3rem 0.24rem 0.6rem;
}

.ov-filter-dot {
  width: 0.6rem;
  height: 0.6rem;
  border: 2px solid var(--filter-color);
  border-radius: 999px;
  background: var(--filter-color);
}

.ov-filter-label {
  color: var(--ov-ink) !important;
}

.ov-filter-only {
  padding: 0.24rem 0.6rem 0.24rem 0.3rem;
  color: var(--ov-muted) !important;
  font-size: 0.68rem;
  letter-spacing: 0.03em;
  text-transform: uppercase;
}

.ov-filter-toggle:hover,
.ov-filter-only:hover,
.ov-filter-toggle:focus-visible,
.ov-filter-only:focus-visible {
  background: color-mix(in srgb, var(--filter-color) 22%, transparent);
}

.ov-filter-only:hover,
.ov-filter-only:focus-visible {
  color: var(--ov-ink) !important;
}

// Switched off: an empty dot, a faint name.
.ov-filter--off {
  border-color: var(--ov-panel-line);
  background: transparent;
}

.ov-filter--off .ov-filter-dot {
  border-color: var(--ov-faint);
  background: transparent;
}

.ov-filter--off .ov-filter-label {
  color: var(--ov-faint) !important;
  text-decoration: line-through;
}

.ov-filter-reset {
  padding: 0.24rem 0.5rem;
  border-radius: 999px;
  color: var(--ov-accent-ink) !important;
}

.ov-filter-reset:hover,
.ov-filter-reset:focus-visible {
  background: var(--ov-accent-soft);
}

.ov-notice {
  margin: -0.25rem 0 0.85rem;
  padding: 0.4rem 0.7rem;
  border-left: 3px solid var(--ov-off);
  border-radius: 8px;
  background: var(--ov-off-soft);
  color: var(--ov-ink) !important;
  font-size: 0.8rem;
  font-weight: 650;
}

.ov-notice--mark {
  border-left-color: var(--ov-life);
  background: color-mix(in srgb, var(--ov-life) 14%, transparent);
}

.ov-notice-button {
  margin-left: 0.6rem;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--ov-accent-ink) !important;
  font-weight: 800;
  cursor: pointer;
}

.ov-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 19rem;
  gap: 1rem;
  align-items: start;
}

// Stretched to the window's edge: the calendar takes the height, the picked day stays
// as tall as it is.
.ov-layout--fit .ov-main {
  align-self: stretch;
  display: flex;
  flex-direction: column;
}

.ov-layout--fit .ov-main > * {
  flex: 1 1 auto;
}

.ov-page--week .ov-layout {
  grid-template-columns: minmax(0, 1fr);
}

.ov-main {
  min-width: 0;
}

.ov-side {
  position: sticky;
  top: 1rem;
  min-width: 0;
}

.ov-hint {
  margin: 0.85rem 0 0;
  color: var(--ov-muted) !important;
  font-size: 0.76rem;
}

.ov-hint-note {
  display: block;
  color: var(--ov-muted) !important;
}

@media (max-width: 1199.98px) {
  .ov-layout {
    grid-template-columns: minmax(0, 1fr) 17rem;
  }
}

@media (max-width: 991.98px) {
  .ov-layout {
    grid-template-columns: minmax(0, 1fr);
  }

  .ov-side {
    position: static;
  }
}

@media (max-width: 575.98px) {
  .ov-page {
    padding: 0.3rem 0.1rem 0.6rem;
  }

  .ov-title-text {
    font-size: 1.35rem;
  }

  // Keys are no use on a phone.
  .ov-hint {
    display: none;
  }
}
</style>

<style lang="scss">
// The flower style clips the page's sheet with overflow: hidden (static/dark.css), which
// would stop the picked day's panel from staying in view while the year scrolls. Clip
// clips the same, but leaves scrolling to the window.
html[data-dashboard-theme='flower'] .aw-container:has(.ov-page) {
  overflow: clip;
}
</style>
