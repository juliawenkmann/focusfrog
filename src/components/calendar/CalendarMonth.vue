<template lang="pug">
//- A month in whole weeks, with the first things of each day.
div.ovm
  div.ovm-head
    span.ovm-corner(aria-hidden="true") Wk
    span.ovm-weekday(
      v-for="(name, index) in weekdays"
      :key="name"
      :class="{ 'ovm-weekday--weekend': index >= 5 }"
    ) {{ name }}
  div.ovm-body(ref="body")
    div.ovm-week(v-for="week in rows" :key="week.start")
      button.ovm-weeknumber(
        type="button"
        :title="'Open week ' + week.week"
        :aria-label="'Open week ' + week.week"
        @click="$emit('open-week', week.start)"
      ) {{ week.week }}
      button.ovm-day(
        v-for="cell in week.cells"
        :key="cell.date"
        type="button"
        :class="cell.classes"
        :aria-label="cell.label"
        :aria-current="cell.isToday ? 'date' : null"
        :aria-pressed="cell.date === selected ? 'true' : 'false'"
        @click="$emit('select', cell.date)"
        @dblclick="$emit('open-week', cell.date)"
      )
        span.ovm-day-top
          span.ovm-day-number {{ cell.number }}
          span.ovm-day-off(v-if="cell.offLabel") {{ cell.offLabel }}
          span.ovm-day-load(v-else-if="cell.load") {{ cell.load }}
        span.ovm-chips
          span.ovm-chip(
            v-for="item in cell.shown"
            :key="item.key"
            :class="['ovm-chip--' + item.kind, { 'ovm-chip--done': item.done }]"
            :style="{ '--item-color': item.color }"
          )
            span.ovm-chip-time(v-if="item.start") {{ item.start }}
            span.ovm-chip-title {{ item.title }}
          span.ovm-more(v-if="cell.more > 0") +{{ cell.more }} more
        //- On a phone the days are too small for words: a dot for each thing.
        span.ovm-dots(aria-hidden="true")
          span.ovm-dot(
            v-for="item in cell.dots"
            :key="item.key"
            :style="{ '--item-color': item.color }"
          )
</template>

<script lang="ts">
import moment from 'moment';
import type { PropType } from 'vue';
import { minutesToTime } from '~/util/calendarBlocks';
import { durationLabel, MonthWeek, OverviewDay } from '~/util/calendarOverview';

const DATE_FORMAT = 'YYYY-MM-DD';
// A day shows as many things as it has room for (at least two), or one fewer and how many
// more there are.
const MIN_CHIPS = 2;
const MAX_DOTS = 4;
// In pixels: a day's own lines (its number, its paddings), and one thing on it.
const DAY_HEAD_HEIGHT = 46;
const CHIP_HEIGHT = 20.5;

export default {
  name: 'CalendarMonth',
  props: {
    weeks: { type: Array as PropType<MonthWeek[]>, required: true },
    days: { type: Object as PropType<Record<string, OverviewDay>>, required: true },
    selected: { type: String, required: true },
    today: { type: String, required: true },
  },
  data() {
    return {
      weekdays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
      // How many things fit on a day at the height the weeks have now.
      maxChips: 3,
      observer: null as ResizeObserver | null,
    };
  },
  computed: {
    rows() {
      return (this.weeks as MonthWeek[]).map(week => ({
        week: week.week,
        start: week.start,
        cells: week.days.map(cell => this.cell(cell.date, cell.inMonth)),
      }));
    },
  },
  mounted() {
    this.measure();
    if (typeof ResizeObserver !== 'undefined') {
      this.observer = new ResizeObserver(() => this.measure());
      this.observer.observe(this.$refs.body as HTMLElement);
    }
  },
  // Another month can have more or fewer weeks, so taller or shorter days.
  updated() {
    this.measure();
  },
  beforeDestroy() {
    this.observer?.disconnect();
  },
  methods: {
    measure() {
      const body = this.$refs.body as HTMLElement | undefined;
      const weeks = (this.weeks as MonthWeek[]).length;
      if (!body || weeks === 0) return;
      const room = Math.floor((body.clientHeight / weeks - DAY_HEAD_HEIGHT) / CHIP_HEIGHT);
      const chips = Math.max(MIN_CHIPS, room);
      if (chips !== this.maxChips) this.maxChips = chips;
    },
    cell(date: string, inMonth: boolean) {
      const day = this.days[date] as OverviewDay | undefined;
      const value = moment(date, DATE_FORMAT);
      const items = (day ? day.items : []).map(item => ({
        key: item.key,
        kind: item.kind,
        title: item.title,
        color: item.color,
        done: item.done,
        // A todo that was done says so with its tick, not with a time.
        start: item.allDay || item.done ? '' : minutesToTime(item.startMinute),
      }));
      const shown = items.length > this.maxChips ? items.slice(0, this.maxChips - 1) : items;
      const weekend = value.isoWeekday() >= 6;
      const isToday = date === this.today;
      const off = Boolean(day && (day.holiday || (day.feiertag && !weekend)));
      const count = items.length;
      return {
        date,
        number: value.date(),
        isToday,
        offLabel: day ? day.feiertag || (day.holiday ? 'Holiday' : '') : '',
        load: day && day.plannedMinutes > 0 ? durationLabel(day.plannedMinutes) : '',
        shown,
        more: count - shown.length,
        dots: items.slice(0, MAX_DOTS),
        label: `${value.format('dddd, MMMM D')}, ${
          count === 0 ? 'nothing planned' : count === 1 ? '1 entry' : `${count} entries`
        }`,
        classes: {
          'ovm-day--outside': !inMonth,
          'ovm-day--today': isToday,
          'ovm-day--selected': date === this.selected,
          'ovm-day--weekend': weekend,
          'ovm-day--off': off,
        },
      };
    },
  },
};
</script>

<style lang="scss" scoped>
// Colours come from the page (the --ov- variables on .ov-page, see views/Calendar.vue).
// Text colours are !important: dark.css sets one for every div, span and button.
.ovm {
  overflow: hidden;
  border: 1px solid var(--ov-panel-line);
  border-radius: 14px;
  background: var(--ov-panel);
  box-shadow: var(--ov-shadow);
  backdrop-filter: var(--ov-blur);
}

.ovm-head,
.ovm-week {
  display: grid;
  grid-template-columns: 2.1rem repeat(7, minmax(0, 1fr));
}

.ovm-head {
  border-bottom: 1px solid var(--ov-line);
}

.ovm-corner,
.ovm-weekday {
  padding: 0.5rem 0.4rem;
  color: var(--ov-muted) !important;
  font-size: 0.7rem;
  font-weight: 800;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}

.ovm-corner {
  color: var(--ov-faint) !important;
  text-align: center;
}

.ovm-weekday--weekend {
  color: var(--ov-faint) !important;
}

.ovm-body {
  display: grid;
  grid-auto-rows: minmax(6.9rem, 1fr);
}

.ovm-week + .ovm-week {
  border-top: 1px solid var(--ov-line);
}

.ovm-weeknumber {
  padding: 0.5rem 0 0;
  border: 0;
  background: transparent;
  color: var(--ov-faint) !important;
  font-size: 0.72rem;
  font-weight: 800;
  cursor: pointer;
}

.ovm-weeknumber:hover,
.ovm-weeknumber:focus-visible {
  background: var(--ov-hover);
  color: var(--ov-accent-ink) !important;
}

.ovm-day {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  min-width: 0;
  padding: 0.35rem 0.35rem 0.4rem;
  border: 0;
  border-left: 1px solid var(--ov-line);
  background: transparent;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.12s ease;
}

.ovm-day--weekend {
  background: var(--ov-quiet);
}

.ovm-day--off {
  background: var(--ov-off-soft);
}

.ovm-day:hover {
  background: var(--ov-hover);
}

.ovm-day--selected,
.ovm-day--selected:hover {
  background: var(--ov-accent-soft);
  box-shadow: inset 0 0 0 2px var(--ov-accent);
}

.ovm-day-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.3rem;
  min-width: 0;
}

.ovm-day-number {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  min-width: 1.6rem;
  height: 1.6rem;
  padding: 0 0.3rem;
  border-radius: 999px;
  color: var(--ov-ink) !important;
  font-size: 0.86rem;
  font-weight: 800;
}

.ovm-day--weekend .ovm-day-number {
  color: var(--ov-muted) !important;
}

.ovm-day--outside .ovm-day-number {
  color: var(--ov-faint) !important;
  font-weight: 650;
}

.ovm-day--outside .ovm-chips,
.ovm-day--outside .ovm-dots,
.ovm-day--outside .ovm-day-off,
.ovm-day--outside .ovm-day-load {
  opacity: 0.55;
}

.ovm-day--today .ovm-day-number {
  background: var(--ov-today);
  color: #ffffff !important;
  box-shadow: 0 4px 10px color-mix(in srgb, var(--ov-today) 35%, transparent);
}

.ovm-day-off,
.ovm-day-load {
  overflow: hidden;
  font-size: 0.68rem;
  font-weight: 750;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ovm-day-off {
  color: var(--ov-off) !important;
}

.ovm-day-load {
  color: var(--ov-muted) !important;
}

.ovm-chips {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.ovm-chip {
  display: flex;
  align-items: baseline;
  gap: 0.3rem;
  min-width: 0;
  padding: 0.08rem 0.35rem;
  border-left: 3px solid var(--item-color);
  border-radius: 5px;
  background: color-mix(in srgb, var(--item-color) var(--ov-tint), var(--ov-tint-base));
  font-size: 0.72rem;
  line-height: 1.35;
}

.ovm-chip--calendar {
  background: repeating-linear-gradient(
    135deg,
    color-mix(in srgb, var(--item-color) var(--ov-tint), var(--ov-tint-base)) 0 6px,
    color-mix(in srgb, var(--item-color) var(--ov-tint-low), var(--ov-tint-base)) 6px 12px
  );
}

// A todo: a small box to tick, not a bar. Ticked when it was done that day.
.ovm-chip--todo {
  border-left: 0;
  background: transparent;
}

.ovm-chip--todo::before {
  flex: 0 0 auto;
  align-self: center;
  width: 0.6rem;
  height: 0.6rem;
  border: 1.5px solid var(--item-color);
  border-radius: 3px;
  content: '';
}

.ovm-chip--done::before {
  background: var(--item-color);
  box-shadow: inset 0 0 0 1.5px var(--ov-panel-solid);
}

.ovm-chip--done .ovm-chip-title {
  color: var(--ov-soft) !important;
}

.ovm-chip-time {
  flex: 0 0 auto;
  color: var(--ov-soft) !important;
  font-size: 0.66rem;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}

.ovm-chip-title {
  overflow: hidden;
  color: var(--ov-ink) !important;
  font-weight: 700;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ovm-more {
  padding-left: 0.35rem;
  color: var(--ov-muted) !important;
  font-size: 0.68rem;
  font-weight: 750;
}

.ovm-dots {
  display: none;
  flex-wrap: wrap;
  gap: 3px;
  justify-content: center;
}

.ovm-dot {
  width: 0.36rem;
  height: 0.36rem;
  border-radius: 999px;
  background: var(--item-color);
}

// Stretched to the window's edge (see .ov-layout--fit in views/Calendar.vue): the weeks
// share the height.
.ov-layout--fit .ovm {
  display: flex;
  flex-direction: column;
}

// The weeks may get a little lower than usual, so that a month fits a laptop's window.
.ov-layout--fit .ovm-body {
  flex: 1 1 auto;
  grid-auto-rows: minmax(5.6rem, 1fr);
}

// Narrow days keep the titles: the times are in the day's details.
@media (max-width: 1299.98px) {
  .ovm-chip-time {
    display: none;
  }
}

@media (max-width: 767.98px) {
  .ovm-head,
  .ovm-week {
    grid-template-columns: 1.5rem repeat(7, minmax(0, 1fr));
  }

  .ovm-body {
    grid-auto-rows: minmax(3.6rem, 1fr);
  }

  .ovm-corner,
  .ovm-weekday {
    padding: 0.4rem 0;
    font-size: 0.62rem;
    letter-spacing: 0;
    text-align: center;
  }

  .ovm-day {
    align-items: center;
    padding: 0.3rem 0.1rem;
  }

  .ovm-day-top {
    justify-content: center;
  }

  .ovm-chips,
  .ovm-day-off,
  .ovm-day-load {
    display: none;
  }

  .ovm-dots {
    display: flex;
  }

  .ovm-weeknumber {
    font-size: 0.62rem;
  }
}
</style>
