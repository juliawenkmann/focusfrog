<template lang="pug">
//- A week as seven lists: everything on each day, in order. (Hour by hour is Time Blocking.)
div.ovw-wrap
  //- An own entry is one band across its days, with its photo. A click opens it. (A deadline
  //- of the university has a band too: a click picks its day.)
  div.ovw-bands(v-if="bands.length > 0")
    button.ovw-band(
      v-for="band in bands"
      :key="band.key"
      type="button"
      :class="{ 'ovw-band--photo': band.photo }"
      :style="band.style"
      :title="band.own ? 'Edit ' + band.title : band.title"
      @click="band.own ? $emit('edit', band.ref) : $emit('select', dates[band.from])"
    )
      span.ovw-band-title {{ band.title }}
  div.ovw
    section.ovw-day(
      v-for="column in columns"
      :key="column.date"
      :data-date="column.date"
      :class="[column.classes, { 'ovw-day--marked': isMarked(column.date) }]"
    )
      button.ovw-head(
        type="button"
        :aria-label="column.long"
        :aria-current="column.isToday ? 'date' : null"
        :aria-pressed="column.date === selected ? 'true' : 'false'"
        @click="$emit('select', column.date)"
      )
        span.ovw-weekday {{ column.weekday }}
        span.ovw-number {{ column.number }}
        span.ovw-off(v-if="column.offLabel") {{ column.offLabel }}
      div.ovw-body
        div.ovw-sums(v-if="column.worked")
          span.ovw-sum.ovw-sum--work {{ column.worked }} worked
        template(v-for="item in column.items")
          //- An own entry can be opened. (On a wide window its band above stands for it.)
          button.ovw-item.ovw-item--life(
            v-if="item.kind === 'life'"
            :key="item.key"
            type="button"
            :class="{ 'ovw-item--banded': item.banded }"
            :style="{ '--item-color': item.color }"
            :title="'Edit ' + item.title"
            @click="$emit('edit', item.ref)"
          )
            span.ovw-item-title {{ item.title }}
            span.ovw-item-source(v-if="item.spanDays > 1") {{ item.time }}
          div.ovw-item(
            v-else
            :key="item.key"
            :class="['ovw-item--' + item.kind, { 'ovw-item--banded': item.banded }]"
            :style="{ '--item-color': item.color }"
            :title="item.title"
          )
            span.ovw-item-time
              | {{ item.time }}
              icon.ovw-item-repeat(v-if="item.repeating" name="redo" scale="0.5")
            span.ovw-item-title {{ item.title }}
            span.ovw-item-source(v-if="item.source || item.location") {{ item.source || item.location }}
        //- The day's todos last, under a heading that hides them (as the Todos switch does).
        button.ovw-todos(
          v-if="column.todos.length > 0"
          type="button"
          title="Hide the todos"
          @click="$emit('toggle-todos')"
        )
          span.ovw-todos-title {{ column.todosTitle }}
          span.ovw-todos-count {{ column.todos.length }}
          icon.ovw-todos-arrow(name="chevron-down" scale="0.55")
        div.ovw-item(
          v-for="item in column.todos"
          :key="item.key"
          :class="['ovw-item--' + item.kind, { 'ovw-item--done': item.done }]"
          :style="{ '--item-color': item.color }"
          :title="item.title"
        )
          span.ovw-item-time
            icon.ovw-item-check(v-if="item.done" name="check" scale="0.55")
            | {{ item.time }}
            icon.ovw-item-repeat(v-if="item.repeating && !item.done" name="redo" scale="0.5")
          span.ovw-item-title {{ item.title }}
          span.ovw-item-source(v-if="item.source || item.location") {{ item.source || item.location }}
        p.ovw-empty(v-if="column.items.length === 0 && column.todos.length === 0") {{ column.emptyText }}
        //- A new own entry on this day: a word, a colour, a photo.
        button.ovw-plan(
          type="button"
          :aria-label="'Add something to ' + column.long"
          @click="$emit('add', column.date)"
        )
          icon(name="plus" scale="0.6")
          span.ovw-plan-text Add
</template>

<script lang="ts">
import 'vue-awesome/icons/check';
import 'vue-awesome/icons/chevron-down';
import 'vue-awesome/icons/plus';
import 'vue-awesome/icons/redo';
import moment from 'moment';
import type { PropType } from 'vue';
import { durationLabel, lifeBands, OverviewDay, todosLabel } from '~/util/calendarOverview';
import { lifeEventInk } from '~/util/lifeEvents';

const DATE_FORMAT = 'YYYY-MM-DD';
// Over a photo, so that the entry's name stays readable.
const PHOTO_SHADE = 'linear-gradient(rgba(15, 23, 42, 0.05) 30%, rgba(15, 23, 42, 0.72))';

export default {
  name: 'CalendarWeek',
  props: {
    dates: { type: Array as PropType<string[]>, required: true },
    days: { type: Object as PropType<Record<string, OverviewDay>>, required: true },
    // Minutes worked per day.
    worked: { type: Object as PropType<Record<string, number>>, required: true },
    // The photos of the own entries that have arrived: a url for each photo id.
    photos: { type: Object as PropType<Record<string, string>>, default: () => ({}) },
    selected: { type: String, required: true },
    // Days marked for a new entry (first and last), or none.
    marked: { type: Object as PropType<{ from: string; to: string } | null>, default: null },
    today: { type: String, required: true },
  },
  computed: {
    bands() {
      return lifeBands(this.dates, this.days).map(band => {
        const photo = band.photoId ? this.photos[band.photoId] || '' : '';
        return {
          key: band.key,
          ref: band.ref,
          own: band.own,
          title: band.title,
          from: band.from,
          to: band.to,
          photo,
          style: {
            gridColumn: `${band.from + 1} / ${band.to + 2}`,
            '--band-color': band.color,
            '--band-ink': lifeEventInk(band.color),
            ...(photo ? { backgroundImage: `${PHOTO_SHADE}, url("${photo}")` } : null),
          },
        };
      });
    },
    columns() {
      return (this.dates as string[]).map((date, index) => {
        const band = this.bands.find(each => each.from <= index && index <= each.to);
        const day = this.days[date] as OverviewDay | undefined;
        const value = moment(date, DATE_FORMAT);
        const weekend = value.isoWeekday() >= 6;
        const isToday = date === this.today;
        const offLabel = day ? day.feiertag || (day.holiday ? 'Holiday' : '') : '';
        const worked = this.worked[date] || 0;
        return {
          date,
          isToday,
          weekday: value.format('ddd'),
          number: value.date(),
          long: value.format('dddd, MMMM D'),
          offLabel,
          worked: worked > 0 ? durationLabel(worked) : '',
          items: (day ? day.items : [])
            .filter(item => item.kind !== 'todo')
            .map(item => ({
              ...item,
              banded: Boolean(band && item.ref === band.ref),
            })),
          todos: (day ? day.items : []).filter(item => item.kind === 'todo'),
          todosTitle: todosLabel(day ? day.items : []),
          emptyText: offLabel || weekend ? 'Free' : date < this.today ? '' : 'Open',
          classes: {
            'ovw-day--today': isToday,
            'ovw-day--selected': date === this.selected,
            'ovw-day--weekend': weekend,
            'ovw-day--off': Boolean(day && (day.holiday || (day.feiertag && !weekend))),
          },
        };
      });
    },
  },
  methods: {
    isMarked(date: string): boolean {
      return Boolean(this.marked && this.marked.from <= date && date <= this.marked.to);
    },
  },
};
</script>

<style lang="scss" scoped>
// Colours come from the page (the --ov- variables on .ov-page, see views/Calendar.vue).
// Text colours are !important: dark.css sets one for every div, span and button.
.ovw-wrap {
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
}

.ovw,
.ovw-bands {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 0.55rem;
  align-items: stretch;
}

.ovw {
  flex: 1 1 auto;
}

// An own entry across its days: its photo, or its colour.
.ovw-band {
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  min-width: 0;
  min-height: 2.9rem;
  padding: 0.4rem 0.7rem 0.45rem;
  overflow: hidden;
  border: 0;
  border-radius: 14px;
  background: linear-gradient(
    135deg,
    var(--band-color),
    color-mix(in srgb, var(--band-color) 82%, #0f172a)
  );
  background-position: center;
  background-size: cover;
  box-shadow: var(--ov-shadow);
  text-align: left;
  cursor: pointer;
  transition: transform 0.12s ease, box-shadow 0.12s ease;
}

.ovw-band--photo {
  min-height: 6.5rem;
}

.ovw-band:hover,
.ovw-band:focus-visible {
  box-shadow: 0 10px 24px color-mix(in srgb, var(--band-color) 35%, transparent);
  transform: translateY(-1px);
}

.ovw-band-title {
  overflow: hidden;
  color: var(--band-ink, #ffffff) !important;
  font-size: 0.98rem;
  font-weight: 800;
  line-height: 1.2;
  text-overflow: ellipsis;
  white-space: nowrap;
}

// On a photo the name is light, with a shadow.
.ovw-band--photo .ovw-band-title {
  color: #ffffff !important;
  text-shadow: 0 1px 3px rgba(15, 23, 42, 0.55);
}

.ovw-day {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 24rem;
  overflow: hidden;
  border: 1px solid var(--ov-panel-line);
  border-radius: 14px;
  background: var(--ov-panel);
  box-shadow: var(--ov-shadow);
  backdrop-filter: var(--ov-blur);
}

.ovw-day--weekend {
  background: var(--ov-panel-quiet);
}

.ovw-day--today {
  border-color: color-mix(in srgb, var(--ov-today) 60%, transparent);
}

// Marked for a new entry.
.ovw-day.ovw-day--marked {
  border-color: var(--ov-life);
  background: color-mix(in srgb, var(--ov-life) 16%, var(--ov-tint-base));
  box-shadow: var(--ov-shadow), 0 0 0 2px var(--ov-life);
}

.ovw-day--selected {
  border-color: var(--ov-accent);
  box-shadow: var(--ov-shadow), 0 0 0 2px var(--ov-accent);
}

.ovw-head {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 0 0.4rem;
  width: 100%;
  padding: 0.55rem 0.65rem 0.5rem;
  border: 0;
  border-bottom: 1px solid var(--ov-line);
  background: transparent;
  text-align: left;
  cursor: pointer;
}

.ovw-head:hover,
.ovw-head:focus-visible {
  background: var(--ov-hover);
}

.ovw-day--off .ovw-head {
  background: var(--ov-off-soft);
}

.ovw-weekday {
  color: var(--ov-muted) !important;
  font-size: 0.72rem;
  font-weight: 800;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.ovw-number {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 2rem;
  height: 2rem;
  padding: 0 0.35rem;
  border-radius: 999px;
  color: var(--ov-ink) !important;
  font-size: 1.15rem;
  font-weight: 800;
}

.ovw-day--today .ovw-number {
  background: var(--ov-today);
  color: #ffffff !important;
  box-shadow: 0 5px 12px color-mix(in srgb, var(--ov-today) 35%, transparent);
}

.ovw-off {
  grid-column: 1 / -1;
  overflow: hidden;
  color: var(--ov-off) !important;
  font-size: 0.7rem;
  font-weight: 750;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ovw-body {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: 0.35rem;
  padding: 0.5rem 0.35rem 0.4rem;
}

.ovw-sums {
  display: flex;
  flex-wrap: wrap;
  gap: 0.1rem 0.5rem;
  padding: 0 0.2rem 0.1rem;
}

.ovw-sum {
  font-size: 0.68rem;
  font-weight: 800;
}

.ovw-sum--work {
  color: var(--ov-work-ink) !important;
}

.ovw-item {
  display: flex;
  flex-direction: column;
  width: 100%;
  min-width: 0;
  padding: 0.38rem 0.42rem 0.42rem;
  border: 0;
  border-left: 3px solid var(--item-color);
  border-radius: 8px;
  background: color-mix(in srgb, var(--item-color) var(--ov-tint), var(--ov-tint-base));
}

.ovw-item--calendar {
  background: repeating-linear-gradient(
    135deg,
    color-mix(in srgb, var(--item-color) var(--ov-tint), var(--ov-tint-base)) 0 6px,
    color-mix(in srgb, var(--item-color) var(--ov-tint-low), var(--ov-tint-base)) 6px 12px
  );
}

// An own entry: fuller than the rest, and a button.
.ovw-item--life {
  background: color-mix(in srgb, var(--item-color) 26%, var(--ov-tint-base));
  text-align: left;
  cursor: pointer;
}

// On a wide window the band above stands for it.
@media (min-width: 900px) {
  .ovw-item--banded {
    display: none;
  }
}

// A todo: outlined, to tell it from time that is blocked.
.ovw-item--todo {
  border: 1px dashed color-mix(in srgb, var(--item-color) 70%, transparent);
  border-left: 3px solid var(--item-color);
  background: transparent;
}

.ovw-item-time {
  overflow: hidden;
  color: var(--ov-soft) !important;
  font-size: 0.68rem;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.ovw-item-repeat {
  margin-left: 0.25rem;
}

// A todo that was done that day: a solid line and a tick, in a quieter tone.
.ovw-item--done {
  border: 0;
  border-left: 3px solid var(--item-color);
  background: var(--ov-well);
}

.ovw-item-check {
  margin-right: 0.25rem;
  color: var(--item-color);
}

.ovw-item--done .ovw-item-title {
  color: var(--ov-soft) !important;
}

.ovw-item-title {
  display: -webkit-box;
  overflow: hidden;
  color: var(--ov-ink) !important;
  font-size: 0.82rem;
  font-weight: 750;
  line-height: 1.25;
  overflow-wrap: anywhere;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
}

.ovw-item-source {
  overflow: hidden;
  color: var(--ov-muted) !important;
  font-size: 0.68rem;
  font-weight: 650;
  text-overflow: ellipsis;
  white-space: nowrap;
}

// The heading of a day's todos: a click folds them away, or brings them back.
.ovw-todos {
  display: flex;
  align-items: center;
  gap: 0.3rem;
  width: 100%;
  min-width: 0;
  padding: 0.2rem 0.3rem;
  border: 0;
  border-radius: 6px;
  background: transparent;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.15s ease;
}

.ovw-todos:hover,
.ovw-todos:focus-visible {
  background: var(--ov-well);
}

.ovw-todos-title {
  overflow: hidden;
  color: var(--ov-muted) !important;
  font-size: 0.64rem;
  font-weight: 800;
  letter-spacing: 0.05em;
  text-overflow: ellipsis;
  text-transform: uppercase;
  white-space: nowrap;
}

.ovw-todos-count {
  color: var(--ov-soft) !important;
  font-size: 0.68rem;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}

.ovw-todos-arrow {
  flex: 0 0 auto;
  margin-left: auto;
  color: var(--ov-muted) !important;
}

.ovw-empty {
  margin: auto 0;
  color: var(--ov-faint) !important;
  font-size: 0.78rem;
  font-weight: 700;
  text-align: center;
}

// A new entry on this day, at the foot of the day.
.ovw-plan {
  display: flex;
  width: 100%;
  border: 0;
  background: transparent;
  cursor: pointer;
  align-items: center;
  justify-content: center;
  gap: 0.25rem;
  margin-top: auto;
  padding: 0.3rem 0.4rem;
  border-radius: 8px;
  color: var(--ov-muted) !important;
  font-size: 0.72rem;
  font-weight: 800;
  text-decoration: none;
  transition: background-color 0.15s ease, color 0.15s ease;
}

.ovw-empty + .ovw-plan {
  margin-top: 0;
}

.ovw-plan:hover,
.ovw-plan:focus-visible {
  background: var(--ov-accent-soft);
  color: var(--ov-accent-ink) !important;
  text-decoration: none;
}

.ovw-plan-text {
  color: inherit !important;
}

// Stretched to the window's edge (see .ov-layout--fit in views/Calendar.vue): the days
// reach down to it.
.ov-layout--fit .ovw-day {
  min-height: 0;
}

// Narrow: the days under each other, each with its date at the left.
@media (max-width: 899.98px) {
  .ovw {
    grid-template-columns: minmax(0, 1fr);
  }

  // The days are under each other: each names its own entries itself.
  .ovw-bands {
    display: none;
  }

  .ovw-day {
    flex-direction: row;
    min-height: 0;
  }

  .ovw-head {
    display: flex;
    flex: 0 0 4.4rem;
    flex-direction: column;
    justify-content: center;
    gap: 0.1rem;
    width: 4.4rem;
    padding: 0.5rem 0.3rem;
    border-right: 1px solid var(--ov-line);
    border-bottom: 0;
    text-align: center;
  }

  .ovw-off {
    max-width: 100%;
  }

  .ovw-body {
    min-width: 0;
    padding: 0.45rem;
  }

  .ovw-empty {
    margin: auto 0;
    padding-left: 0.2rem;
    text-align: left;
  }

  .ovw-plan {
    justify-content: flex-start;
    padding-left: 0.2rem;
  }
}
</style>
