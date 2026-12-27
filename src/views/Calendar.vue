<template lang="pug">
div.ov-page(:class="'ov-page--' + mode")
  header.ov-header
    div.ov-title
      h3.ov-title-text {{ title }}
      span.ov-subtitle {{ subtitle }}
    div.ov-toolbar
      b-button-group(size="sm")
        b-button(
          variant="outline-secondary"
          :title="'Previous ' + mode"
          :aria-label="'Previous ' + mode"
          @click="shift(-1)"
        )
          icon(name="chevron-left")
        b-button(:variant="holdsToday ? 'primary' : 'outline-secondary'" @click="goToday") Today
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

  div.ov-stats(aria-label="In view")
    div.ov-stat(v-for="tile in statTiles" :key="tile.label" :class="'ov-stat--' + tile.tone")
      span.ov-stat-value {{ tile.value }}
      span.ov-stat-label {{ tile.label }}

  div.ov-layout
    main.ov-main
      calendar-year(
        v-if="mode === 'year'"
        :months="months"
        :days="days"
        :worked="worked"
        :shade="shade"
        :selected="selected"
        :today="todayKey"
        @select="select"
        @open-month="openMonth"
        @shade="setShade"
      )
      calendar-month(
        v-else-if="mode === 'month'"
        :weeks="weeks"
        :days="days"
        :selected="selected"
        :today="todayKey"
        @select="select"
        @open-week="openWeek"
      )
      calendar-week(
        v-else
        :dates="dates"
        :days="days"
        :worked="worked"
        :selected="selected"
        :today="todayKey"
        @select="select"
      )
    //- The week shows everything on its days itself, and takes the whole width.
    aside.ov-side(v-if="mode !== 'week'" ref="side")
      calendar-day-panel(
        :day="selectedDay"
        :today="todayKey"
        :worked="worked[selected]"
        :loaded="loaded"
      )

  p.ov-hint
    | {{ hint }}
    span.ov-hint-note(v-if="hiddenNote") {{ hiddenNote }}
    span.ov-hint-note(v-if="feedNote") {{ feedNote }}
    span.ov-hint-note(v-if="workedNote") {{ workedNote }}
</template>

<script lang="ts">
import 'vue-awesome/icons/chevron-left';
import 'vue-awesome/icons/chevron-right';
import moment from 'moment';
import { mapState } from 'pinia';
import CalendarDayPanel from '~/components/calendar/CalendarDayPanel.vue';
import CalendarMonth from '~/components/calendar/CalendarMonth.vue';
import CalendarWeek from '~/components/calendar/CalendarWeek.vue';
import CalendarYear from '~/components/calendar/CalendarYear.vue';
import { useSettingsStore } from '~/stores/settings';
import { calendarFeedSource, fetchCalendarFeed } from '~/sync/calendarFeed';
import type { TimeBlock } from '~/util/calendarBlocks';
import type { CalendarFeed } from '~/util/calendarEntries';
import {
  durationLabel,
  isOverviewMode,
  monthWeeks,
  MonthWeek,
  overviewDates,
  OverviewDay,
  overviewDays,
  OverviewMode,
  overviewStats,
  OverviewStats,
  overviewTitle,
  rangeHolds,
  readableBlocks,
  shiftAnchor,
  weekLabel,
  weekNumbersLabel,
  workedMinutes,
  yearMonths,
} from '~/util/calendarOverview';
import { addDays } from '~/util/dayStrip';
import { currentDaySums, DAY_SUMS_KEY } from '~/util/daySums';
import type { DaySum } from '~/util/daySums';
import { onStoredValueChange, peekStoredValue } from '~/util/focusfrogStorage';
import {
  creditedHolidays,
  freeDayLabel,
  holidayDays,
  normalizeHolidayChoices,
} from '~/util/timeOff';
import type { HolidayDay } from '~/util/timeOff';
import { normalizePlannableTodos } from '~/util/todoPlanning';
import type { PlannableTodo } from '~/util/todoPlanning';
import { normalizeTodoProjects } from '~/util/todoProjects';
import type { TodoProject } from '~/util/todoProjects';
import { MANUAL_WORK_SERVER_KEY, normalizeManualWorkEntries } from '~/util/workDay';
import type { ManualWorkEntry } from '~/util/workDay';

type Shade = 'plans' | 'hours';

const DATE_FORMAT = 'YYYY-MM-DD';
const MODE_STORAGE_KEY = 'focusfrog.calendar.view';
const SHADE_STORAGE_KEY = 'focusfrog.calendar.shade';
// Kept by Time Blocking: its copy of the blocks, and what its sidebar hides.
const TIME_BLOCK_STORAGE_KEY = 'focusfrog.timeBlocks.v1';
const HIDDEN_PROJECTS_STORAGE_KEY = 'focusfrog.timeBlocks.hiddenProjects';
const HIDDEN_CALENDARS_STORAGE_KEY = 'focusfrog.timeBlocks.hiddenCalendars';
// The Mac's calendar entries are asked for around the days in view, and again now and then.
const FEED_MARGIN_DAYS = 45;
const FEED_REFRESH_MS = 5 * 60 * 1000;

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

function initialMode(): OverviewMode {
  const saved = readPreference(MODE_STORAGE_KEY);
  return isOverviewMode(saved) ? saved : 'month';
}

export default {
  name: 'Calendar',
  components: { CalendarDayPanel, CalendarMonth, CalendarWeek, CalendarYear },
  data() {
    return {
      mode: initialMode() as OverviewMode,
      shade: (readPreference(SHADE_STORAGE_KEY) === 'hours' ? 'hours' : 'plans') as Shade,
      // The day picked; the week, month or year in view is the one around it.
      selected: today(),
      todayKey: today(),
      todayTimer: 0,
      // Everything below is only read here: Time Blocking, Todos and Hours keep it.
      blocks: [] as TimeBlock[],
      todos: [] as PlannableTodo[],
      projects: [] as TodoProject[],
      daySums: {} as Record<string, DaySum>,
      manualWork: [] as ManualWorkEntry[],
      loaded: false,
      // The Mac's calendar entries (null: none here, as on a phone) and the days asked for.
      feed: null as CalendarFeed | null,
      feedRange: null as { from: string; to: string } | null,
      feedRequest: 0,
      feedTimer: 0,
      hiddenProjects: savedIds(HIDDEN_PROJECTS_STORAGE_KEY),
      hiddenCalendars: savedIds(HIDDEN_CALENDARS_STORAGE_KEY),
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
        todayKey: this.todayKey,
        startOfDay: this.startOfDay,
      });
    },
    days(): Record<string, OverviewDay> {
      return overviewDays(this.dates, {
        blocks: this.blocks,
        todos: this.todos,
        projects: this.projects,
        entries: this.feed ? this.feed.events : [],
        calendars: this.feed ? this.feed.calendars : [],
        hiddenProjects: this.hiddenProjects,
        hiddenCalendars: this.hiddenCalendars,
        holidays: new Set(
          (this.holidayList as HolidayDay[]).filter(each => each.counted).map(each => each.date)
        ),
      });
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
      const tiles = [
        { label: 'Planned', value: totalLabel(stats.plannedMinutes), tone: 'plan' },
        {
          label: stats.blocks === 1 ? 'Block' : 'Blocks',
          value: String(stats.blocks),
          tone: 'plan',
        },
        {
          label: stats.todos === 1 ? 'Todo due' : 'Todos due',
          value: String(stats.todos),
          tone: 'todo',
        },
        {
          label: stats.daysOff === 1 ? 'Day off' : 'Days off',
          value: String(stats.daysOff),
          tone: 'off',
        },
      ];
      if (this.feed && this.feed.status === 'granted') {
        tiles.splice(2, 0, {
          label: stats.events === 1 ? 'Calendar entry' : 'Calendar entries',
          value: String(stats.events),
          tone: 'event',
        });
      }
      if (workedTotal > 0) {
        tiles.push({ label: 'Worked', value: totalLabel(workedTotal), tone: 'work' });
      }
      return tiles;
    },
    title(): string {
      return overviewTitle(this.mode, this.selected);
    },
    subtitle(): string {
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
    hint(): string {
      const keys = '← → to browse, T for today, Y M W to switch';
      if (this.mode === 'week') return `Everything on each day, in order · ${keys}`;
      const zoom =
        this.mode === 'year' ? 'a month’s name to open it' : 'a week number to open that week';
      return `Click a day to see what is on it, ${zoom} · ${keys}`;
    },
    hiddenNote(): string {
      const count = this.hiddenProjects.length + this.hiddenCalendars.length;
      if (count === 0) return '';
      return `${count} ${
        count === 1 ? 'project or calendar is' : 'projects or calendars are'
      } hidden in Time Blocking, and here`;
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
    dates() {
      void this.loadFeed();
    },
  },
  mounted() {
    void this.loadSources();
    for (const key of [
      'timeBlocks',
      'todos',
      'todoProjects',
      DAY_SUMS_KEY,
      MANUAL_WORK_SERVER_KEY,
    ] as const) {
      this.$once(
        'hook:beforeDestroy',
        onStoredValueChange(key, () => void this.loadSources())
      );
    }
    void this.loadFeed(true);
    this.feedTimer = window.setInterval(() => void this.loadFeed(true), FEED_REFRESH_MS);
    this.todayTimer = window.setInterval(() => {
      this.todayKey = today();
    }, 60 * 1000);
    window.addEventListener('focus', this.refresh);
    window.addEventListener('keydown', this.handleKeydown);
  },
  beforeDestroy() {
    if (this.feedTimer) window.clearInterval(this.feedTimer);
    if (this.todayTimer) window.clearInterval(this.todayTimer);
    window.removeEventListener('focus', this.refresh);
    window.removeEventListener('keydown', this.handleKeydown);
  },
  methods: {
    async loadSources() {
      const [blocks, todos, projects, daySums, manualWork] = await Promise.all([
        peekStoredValue('timeBlocks'),
        peekStoredValue('todos'),
        peekStoredValue('todoProjects'),
        peekStoredValue(DAY_SUMS_KEY),
        peekStoredValue(MANUAL_WORK_SERVER_KEY),
      ]);
      // Without the cloud or FocusFrog's server, Time Blocking's own copy is all there is.
      const stored = Array.isArray(blocks.value) && blocks.value.length > 0;
      this.blocks = readableBlocks(
        blocks.fromCloud || stored ? blocks.value : savedList(TIME_BLOCK_STORAGE_KEY)
      );
      this.todos = normalizePlannableTodos(todos.value);
      this.projects = normalizeTodoProjects(projects.value);
      this.daySums = currentDaySums(daySums.value);
      this.manualWork = normalizeManualWorkEntries(manualWork.value);
      this.loaded = true;
    },
    // Asked for when the page opens, now and then, when the window comes back, and when the
    // days in view leave what was asked for.
    async loadFeed(force = false) {
      if (!calendarFeedSource()) return;
      const dates = this.dates as string[];
      const first = dates[0];
      const last = dates[dates.length - 1];
      const range = this.feedRange as { from: string; to: string } | null;
      if (!force && range && range.from <= first && last <= range.to) return;
      const from = addDays(first, -FEED_MARGIN_DAYS);
      const to = addDays(last, FEED_MARGIN_DAYS);
      const request = ++this.feedRequest;
      const feed = await fetchCalendarFeed(from, to);
      // A newer request is on its way, or the server was not reached: the last entries stay.
      if (request !== this.feedRequest || !feed) return;
      this.feed = feed;
      this.feedRange = { from, to };
    },
    refresh() {
      this.todayKey = today();
      this.hiddenProjects = savedIds(HIDDEN_PROJECTS_STORAGE_KEY);
      this.hiddenCalendars = savedIds(HIDDEN_CALENDARS_STORAGE_KEY);
      void this.loadSources();
      void this.loadFeed(true);
    },
    select(date: string) {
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
      if (key === 'arrowleft') this.shift(-1);
      else if (key === 'arrowright') this.shift(1);
      else if (key === 't') this.goToday();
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
  // Time that is planned is blue, time that was worked green (as on the Hours page).
  --ov-plan: #2563eb;
  --ov-plan-ink: #1d4ed8;
  --ov-plan-1: #dbeafe;
  --ov-plan-2: #93c5fd;
  --ov-plan-3: #2563eb;
  --ov-plan-4: #1e3a8a;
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
  --ov-today-ink: #f9a8d4;
  --ov-off: #fbbf24;
  --ov-off-soft: rgba(245, 158, 11, 0.18);
  --ov-todo: #c4b5fd;
  --ov-plan: #60a5fa;
  --ov-plan-ink: #93c5fd;
  --ov-plan-1: #1a2947;
  --ov-plan-2: #23407a;
  --ov-plan-3: #2f64bc;
  --ov-plan-4: #60a5fa;
  --ov-work: #34d399;
  --ov-work-ink: #6ee7b7;
  --ov-work-1: #12302b;
  --ov-work-2: #14503f;
  --ov-work-3: #0a7c5c;
  --ov-work-4: #34d399;
  --ov-heat-ink-4: #0b1220;
  --ov-tint: 32%;
  --ov-tint-low: 18%;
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

.ov-stat--plan {
  --stat-color: var(--ov-plan);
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

.ov-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 19rem;
  gap: 1rem;
  align-items: start;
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
