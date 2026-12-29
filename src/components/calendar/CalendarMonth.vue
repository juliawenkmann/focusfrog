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
      //- An own entry is one band across its days in the week: its photo, or its colour. So is
      //- a deadline.
      div.ovm-band(
        v-for="band in week.bands"
        :key="band.key"
        :class="{ 'ovm-band--photo': band.photo }"
        :style="band.style"
        aria-hidden="true"
      )
        span.ovm-band-title {{ band.title }}
      button.ovm-weeknumber(
        type="button"
        :title="'Open week ' + week.week"
        :aria-label="'Open week ' + week.week"
        @click="$emit('open-week', week.start)"
      ) {{ week.week }}
      button.ovm-day(
        v-for="(cell, index) in week.cells"
        :key="cell.date"
        type="button"
        :data-date="cell.date"
        :class="[cell.classes, { 'ovm-day--marked': isMarked(cell.date) }]"
        :style="{ gridColumn: index + 2 }"
        :aria-label="cell.label"
        :aria-current="cell.isToday ? 'date' : null"
        :aria-pressed="cell.date === selected ? 'true' : 'false'"
        @click="$emit('select', cell.date)"
        @dblclick="$emit('open-week', cell.date)"
      )
        span.ovm-day-top
          span.ovm-day-number {{ cell.number }}
          span.ovm-day-off(v-if="cell.offLabel") {{ cell.offLabel }}
        span.ovm-chips
          span.ovm-chip(
            v-for="item in cell.shown"
            :key="item.key"
            :class="['ovm-chip--' + item.kind, { 'ovm-chip--done': item.done, 'ovm-chip--band': item.banded }]"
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
import { LifeBand, lifeBands, MonthWeek, OverviewDay } from '~/util/calendarOverview';
import { lifeEventInk } from '~/util/lifeEvents';

// Over a photo, so that the day numbers and the entry's name stay readable.
const PHOTO_SHADE =
  'linear-gradient(rgba(15, 23, 42, 0.36), rgba(15, 23, 42, 0.08) 45%, rgba(15, 23, 42, 0.3))';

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
    // The photos of the own entries that have arrived: a url for each photo id.
    photos: { type: Object as PropType<Record<string, string>>, default: () => ({}) },
    selected: { type: String, required: true },
    // Days marked for a new entry (first and last), or none.
    marked: { type: Object as PropType<{ from: string; to: string } | null>, default: null },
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
      return (this.weeks as MonthWeek[]).map(week => {
        const bands = lifeBands(
          week.days.map(cell => cell.date),
          this.days
        ).map(band => ({ ...band, photo: band.photoId ? this.photos[band.photoId] || '' : '' }));
        const bandOf = (index: number) =>
          bands.find(band => band.from <= index && index <= band.to) || null;
        return {
          week: week.week,
          start: week.start,
          bands: bands.map(band => ({
            key: band.key,
            title: band.title,
            photo: band.photo,
            style: {
              // The first column holds the week's number.
              gridColumn: `${band.from + 2} / ${band.to + 3}`,
              '--band-color': band.color,
              '--band-ink': lifeEventInk(band.color),
              ...(band.photo ? { backgroundImage: `${PHOTO_SHADE}, url("${band.photo}")` } : null),
            },
          })),
          cells: week.days.map((cell, index) => this.cell(cell.date, cell.inMonth, bandOf(index))),
        };
      });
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
    isMarked(date: string): boolean {
      return Boolean(this.marked && this.marked.from <= date && date <= this.marked.to);
    },
    cell(date: string, inMonth: boolean, band: (LifeBand & { photo: string }) | null) {
      const day = this.days[date] as OverviewDay | undefined;
      const value = moment(date, DATE_FORMAT);
      const items = (day ? day.items : [])
        .map(item => ({
          key: item.key,
          kind: item.kind,
          title: item.title,
          color: item.color,
          done: item.done,
          // The entry the day's band shows: it keeps its line (the band's name is drawn
          // there, across the days), so it comes first.
          banded: Boolean(band && item.ref === band.ref),
          // A todo that was done says so with its tick, not with a time.
          start: item.allDay || item.done ? '' : minutesToTime(item.startMinute),
        }))
        .sort((a, b) => Number(b.banded) - Number(a.banded));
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
        shown,
        more: count - shown.length,
        dots: items.slice(0, MAX_DOTS),
        label: `${value.format('dddd, MMMM D')}, ${
          count === 0 ? 'nothing on it' : count === 1 ? '1 entry' : `${count} entries`
        }`,
        classes: {
          'ovm-day--outside': !inMonth,
          'ovm-day--today': isToday,
          'ovm-day--selected': date === this.selected,
          'ovm-day--weekend': weekend,
          'ovm-day--off': off,
          'ovm-day--band': Boolean(band),
          'ovm-day--photo': Boolean(band && band.photo),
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
  grid-row: 1;
  grid-column: 1;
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

// An own entry's band lies under its days: the days are see-through there.
.ovm-band {
  position: relative;
  z-index: 0;
  grid-row: 1;
  min-width: 0;
  margin: 2px 1px 2px 2px;
  overflow: hidden;
  border-radius: 9px;
  background: linear-gradient(
    135deg,
    color-mix(in srgb, var(--band-color) 34%, var(--ov-tint-base)),
    color-mix(in srgb, var(--band-color) 16%, var(--ov-tint-base))
  );
  background-position: center;
  background-size: cover;
  pointer-events: none;
}

// Its name, on the line its days keep free for it (under the day's number).
.ovm-band-title {
  position: absolute;
  top: calc(2.2rem - 2px);
  left: 0.3rem;
  max-width: calc(100% - 0.6rem);
  padding: 0.08rem 0.45rem;
  overflow: hidden;
  border-radius: 5px;
  background: var(--band-color);
  color: var(--band-ink, #ffffff) !important;
  font-size: 0.72rem;
  font-weight: 800;
  line-height: 1.35;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ovm-band--photo .ovm-band-title {
  background: rgba(15, 23, 42, 0.62);
  color: #ffffff !important;
  backdrop-filter: blur(3px);
}

.ovm-day {
  position: relative;
  z-index: 1;
  grid-row: 1;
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

.ovm-day--band {
  border-left-color: transparent;
  background: transparent;
}

.ovm-day:hover {
  background: var(--ov-hover);
}

.ovm-day--selected,
.ovm-day--selected:hover {
  background: var(--ov-accent-soft);
  box-shadow: inset 0 0 0 2px var(--ov-accent);
}

// Marked for a new entry.
.ovm-day--marked,
.ovm-day--marked:hover {
  background: color-mix(in srgb, var(--ov-life) 30%, transparent);
  box-shadow: inset 0 0 0 2px var(--ov-life);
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
.ovm-day--outside .ovm-day-off {
  opacity: 0.55;
}

.ovm-day--today .ovm-day-number {
  background: var(--ov-today);
  color: #ffffff !important;
  box-shadow: 0 4px 10px color-mix(in srgb, var(--ov-today) 35%, transparent);
}

.ovm-day-off {
  overflow: hidden;
  color: var(--ov-off) !important;
  font-size: 0.68rem;
  font-weight: 750;
  text-overflow: ellipsis;
  white-space: nowrap;
}

// On a photo: light words with a shadow.
.ovm-day--photo .ovm-day-number,
.ovm-day--photo .ovm-day-off,
.ovm-day--photo .ovm-more {
  color: #ffffff !important;
  text-shadow: 0 1px 3px rgba(15, 23, 42, 0.75);
}

.ovm-day--photo.ovm-day--outside .ovm-day-number {
  color: rgba(255, 255, 255, 0.78) !important;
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

// The line the band's name is drawn on.
.ovm-chip.ovm-chip--band {
  visibility: hidden;
}

// On a photo the other things of the day get solid ground.
.ovm-day--photo .ovm-chip {
  background: color-mix(in srgb, var(--item-color) 16%, var(--ov-panel-solid));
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
  .ovm-band-title {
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
