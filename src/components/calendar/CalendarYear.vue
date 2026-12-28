<template lang="pug">
//- The whole year: twelve small months. Each day takes the colour of what is on it (an
//- own entry, a birthday, a day off), or is shaded by the hours worked.
div.ovy(:style="{ '--date-lines': dateLines }")
  div.ovy-bar
    div.ovy-legend(aria-hidden="true")
      template(v-if="shade === 'events'")
        span.ovy-legend-text Each day has the colour of its switch above
      template(v-else)
        span.ovy-legend-text Less
        span.ovy-swatch(v-for="level in 5" :key="level" :class="'ovy-heat-' + shade + '-' + (level - 1)")
        span.ovy-legend-text More
      span.ovy-key
        span.ovy-key-off
        span.ovy-legend-text Day off
      span.ovy-key
        span.ovy-key-dot
        span.ovy-legend-text Todo due
    b-button-group(size="sm" aria-label="Colour the days by")
      b-button(
        v-for="option in shadeOptions"
        :key="option.value"
        :variant="shade === option.value ? 'primary' : 'outline-secondary'"
        :aria-pressed="shade === option.value ? 'true' : 'false'"
        :title="option.title"
        @click="$emit('shade', option.value)"
      ) {{ option.text }}

  div.ovy-grid
    section.ovy-month(
      v-for="month in cards"
      :key="month.date"
      :class="{ 'ovy-month--current': month.isCurrent, 'ovy-month--cover': month.cover }"
    )
      //- The photo of an own entry in this month, across the top of it.
      span.ovy-cover(v-if="month.cover" :style="{ backgroundImage: month.cover }" aria-hidden="true")
      button.ovy-month-name(type="button" :title="'Open ' + month.long" @click="$emit('open-month', month.date)")
        span.ovy-month-text {{ month.name }}
        span.ovy-month-sum(v-if="month.sum") {{ month.sum }}
      div.ovy-days
        span.ovy-weekday(v-for="(letter, index) in weekdays" :key="'wd-' + index") {{ letter }}
        //- An own entry's photo lies under its days, once across all it has in a week.
        span.ovy-photo(
          v-for="photo in month.photos"
          :key="photo.key"
          :style="photo.style"
          aria-hidden="true"
        )
        template(v-for="cell in month.cells")
          button.ovy-day(
            v-if="cell.inMonth"
            :key="cell.date"
            type="button"
            :data-date="cell.date"
            :class="[cell.classes, { 'ovy-day--marked': isMarked(cell.date) }]"
            :style="cell.style"
            :title="cell.title"
            :aria-label="cell.title"
            :aria-current="cell.isToday ? 'date' : null"
            :aria-pressed="cell.date === selected ? 'true' : 'false'"
            @click="$emit('select', cell.date)"
            @dblclick="$emit('open-month', cell.date)"
          )
            span.ovy-day-number {{ cell.number }}
            span.ovy-day-dot(v-if="cell.todos > 0" aria-hidden="true")
          span.ovy-gap(v-else :key="month.date + cell.date" :style="cell.style" aria-hidden="true")
      //- The dates of the month worth knowing: trips, birthdays, Feiertage, holidays.
      ul.ovy-dates(v-if="shade === 'events'" :class="{ 'ovy-dates--none': month.dates.length === 0 }")
        li(v-for="date in month.dates" :key="date.key")
          button.ovy-date(
            type="button"
            :class="'ovy-date--' + date.kind"
            :style="date.color ? { '--date-color': date.color } : null"
            :title="date.days + ' ' + month.name + ': ' + date.title"
            @click="$emit('select', date.from)"
          )
            span.ovy-date-days {{ date.days }}
            span.ovy-date-title {{ date.title }}
        li(v-if="month.moreDates > 0")
          button.ovy-date.ovy-date--more(type="button" @click="$emit('open-month', month.date)")
            | +{{ month.moreDates }} more
</template>

<script lang="ts">
import moment from 'moment';
import type { PropType } from 'vue';
import {
  dayEvent,
  durationLabel,
  heatLevel,
  KeyDate,
  keyDateDays,
  monthKeyDates,
  monthWeeks,
  OverviewDay,
  pickKeyDates,
} from '~/util/calendarOverview';

const DATE_FORMAT = 'YYYY-MM-DD';
// How many days of the month a date takes, less one.
const keyDateLength = (date: KeyDate) =>
  moment(date.to, DATE_FORMAT).diff(moment(date.from, DATE_FORMAT), 'days');
// A month names this many dates, then says how many more there are.
const MAX_DATES = 4;
// Over a month's photo, so that its name stays readable.
const PHOTO_SHADE = 'linear-gradient(rgba(15, 23, 42, 0.5), rgba(15, 23, 42, 0.12))';
// The same for the small days, whose numbers are all over it.
const DAY_SHADE = 'linear-gradient(rgba(15, 23, 42, 0.3), rgba(15, 23, 42, 0.3))';

export default {
  name: 'CalendarYear',
  props: {
    // The first day of each month.
    months: { type: Array as PropType<string[]>, required: true },
    days: { type: Object as PropType<Record<string, OverviewDay>>, required: true },
    // Minutes worked per day.
    worked: { type: Object as PropType<Record<string, number>>, required: true },
    shade: { type: String as PropType<'events' | 'hours'>, required: true },
    // The photos of the own entries that have arrived: a url for each photo id.
    photos: { type: Object as PropType<Record<string, string>>, default: () => ({}) },
    selected: { type: String, required: true },
    // Days marked for a new entry (first and last), or none.
    marked: { type: Object as PropType<{ from: string; to: string } | null>, default: null },
    today: { type: String, required: true },
  },
  data() {
    return {
      weekdays: ['M', 'T', 'W', 'T', 'F', 'S', 'S'],
      shadeOptions: [
        {
          value: 'events',
          text: 'Events',
          title: 'Colour each day by its all-day entries: trips, birthdays, days off',
        },
        { value: 'hours', text: 'Hours', title: 'Shade each day by the hours worked on it' },
      ],
    };
  },
  computed: {
    // The longest list of dates under a month: every month keeps that much room, so the
    // days are the same size in all twelve.
    dateLines(): number {
      return Math.max(
        0,
        ...this.cards.map(month => month.dates.length + (month.moreDates > 0 ? 1 : 0))
      );
    },
    cards() {
      const events = this.shade === 'events';
      return (this.months as string[]).map(first => {
        const value = moment(first, DATE_FORMAT);
        const cells = monthWeeks(first)
          .flatMap(week => week.days)
          .map((cell, index) => {
            // Each day names its place (the letters are the first row), so that a photo can
            // lie under it without moving it on.
            const place = { gridRow: Math.floor(index / 7) + 2, gridColumn: (index % 7) + 1 };
            if (!cell.inMonth) return { date: cell.date, inMonth: false, style: place };
            const own = this.cell(cell.date);
            return { ...own, style: { ...own.style, ...place } };
          });
        // An entry over several days reads as one band: its days join up within a week.
        cells.forEach((cell, index) => {
          if (!cell.inMonth || !cell.event) return;
          const same = (other, inRow: boolean) =>
            inRow && other && other.inMonth && other.event === cell.event;
          cell.classes.push({
            'ovy-day--join-left': same(cells[index - 1], index % 7 !== 0),
            'ovy-day--join-right': same(cells[index + 1], index % 7 !== 6),
          });
        });
        const photos = [] as { key: string; url: string; row: number; from: number; to: number }[];
        cells.forEach((cell, index) => {
          if (!cell.inMonth || !cell.photo) return;
          const row = Math.floor(index / 7) + 2;
          const column = (index % 7) + 1;
          const last = photos[photos.length - 1];
          if (last && last.url === cell.photo && last.row === row && last.to === column) {
            last.to = column + 1;
          } else {
            photos.push({ key: cell.date, url: cell.photo, row, from: column, to: column + 1 });
          }
        });
        const minutes = cells.reduce((total, cell) => total + (cell.inMonth ? cell.minutes : 0), 0);
        const keyDates = monthKeyDates(first, this.days);
        const dates = pickKeyDates(events ? keyDates : [], MAX_DATES);
        // The month's photo: that of its longest own entry that has one.
        const photo = keyDates
          .filter(date => date.kind === 'life' && date.photoId && this.photos[date.photoId])
          .sort((a, b) => keyDateLength(b) - keyDateLength(a))
          .map(date => this.photos[date.photoId])[0];
        return {
          date: first,
          name: value.format('MMMM'),
          long: value.format('MMMM YYYY'),
          isCurrent: first.slice(0, 7) === this.today.slice(0, 7),
          cover: photo ? `${PHOTO_SHADE}, url("${photo}")` : '',
          sum: minutes > 0 ? durationLabel(Math.round(minutes / 60) * 60 || minutes) : '',
          cells,
          photos: photos.map(each => ({
            key: `photo:${each.key}`,
            style: {
              gridRow: each.row,
              gridColumn: `${each.from} / ${each.to}`,
              backgroundImage: `${DAY_SHADE}, url("${each.url}")`,
            },
          })),
          dates: dates.shown.map(date => ({ ...date, days: keyDateDays(date) })),
          moreDates: dates.more,
        };
      });
    },
  },
  methods: {
    isMarked(date: string): boolean {
      return Boolean(this.marked && this.marked.from <= date && date <= this.marked.to);
    },
    cell(date: string) {
      const day = this.days[date] as OverviewDay | undefined;
      const value = moment(date, DATE_FORMAT);
      const worked = this.worked[date] || 0;
      const events = this.shade === 'events';
      const minutes = events ? 0 : worked;
      const event = events ? dayEvent(day) : null;
      const photo = event && event.photoId ? this.photos[event.photoId] || '' : '';
      const weekend = value.isoWeekday() >= 6;
      const off = Boolean(day && (day.holiday || (day.feiertag && !weekend)));
      // Only what is still to do gets a dot; what was done shows in the month and the week.
      const todos = day ? day.items.filter(item => item.kind === 'todo' && !item.done).length : 0;
      const done = day ? day.items.filter(item => item.done).length : 0;
      const allDay = day
        ? day.items
            .filter(item => item.kind === 'life' || (item.kind === 'calendar' && item.allDay))
            .map(item => item.title)
        : [];
      const entries = day ? day.items.length - todos - done - allDay.length : 0;
      const isToday = date === this.today;
      const parts = [
        value.format('ddd, MMM D'),
        day && day.feiertag,
        day && day.holiday && 'Holiday',
        ...allDay,
        worked > 0 && `${durationLabel(worked)} worked`,
        entries > 0 && `${entries} ${entries === 1 ? 'entry' : 'entries'}`,
        todos > 0 && `${todos} ${todos === 1 ? 'todo' : 'todos'} due`,
        done > 0 && `${done} ${done === 1 ? 'todo' : 'todos'} done`,
      ];
      return {
        date,
        inMonth: true,
        number: value.date(),
        minutes,
        todos,
        isToday,
        // The entry that colours the day (its id), for joining its days up.
        event: event ? event.ref : '',
        photo,
        style: event ? { '--event-color': event.color } : null,
        title: parts.filter(Boolean).join(' · '),
        classes: [
          events ? 'ovy-heat-events-0' : `ovy-heat-${this.shade}-${heatLevel(minutes)}`,
          {
            'ovy-day--event': Boolean(event),
            'ovy-day--life': Boolean(event && event.kind === 'life'),
            'ovy-day--photo': Boolean(photo),
            'ovy-day--today': isToday,
            'ovy-day--selected': date === this.selected,
            'ovy-day--off': off,
            'ovy-day--weekend': weekend,
          },
        ] as unknown[],
      };
    },
  },
};
</script>

<style lang="scss" scoped>
// Colours come from the page (the --ov- variables on .ov-page, see views/Calendar.vue).
// Text colours are !important: dark.css sets one for every div, span and button.
.ovy {
  display: grid;
  gap: 0.8rem;
}

.ovy-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 1rem;
}

.ovy-legend,
.ovy-key {
  display: flex;
  align-items: center;
  gap: 0.28rem;
}

.ovy-legend {
  flex-wrap: wrap;
}

.ovy-key {
  margin-left: 0.7rem;
}

.ovy-legend-text {
  color: var(--ov-muted) !important;
  font-size: 0.74rem;
  font-weight: 700;
}

.ovy-swatch {
  width: 0.95rem;
  height: 0.95rem;
  border-radius: 4px;
}

.ovy-key-off {
  width: 0.95rem;
  height: 0.95rem;
  border-radius: 4px;
  background: var(--ov-off-soft);
  box-shadow: inset 0 0 0 1.5px var(--ov-off);
}

.ovy-key-dot {
  width: 0.4rem;
  height: 0.4rem;
  border-radius: 999px;
  background: var(--ov-todo);
}

.ovy-grid {
  display: grid;
  // Four, three, two or six months in a row: twelve always fill the rows.
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 0.8rem;
}

@media (min-width: 1700px) {
  .ovy-grid {
    grid-template-columns: repeat(6, minmax(0, 1fr));
  }
}

@media (max-width: 1199.98px) {
  .ovy-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

.ovy-month {
  padding: 0.7rem 0.75rem 0.8rem;
  border: 1px solid var(--ov-panel-line);
  border-radius: 14px;
  background: var(--ov-panel);
  box-shadow: var(--ov-shadow);
  backdrop-filter: var(--ov-blur);
}

// A month with a photo: across its top, fading out into the days.
.ovy-month--cover {
  position: relative;
  overflow: hidden;
}

.ovy-cover {
  position: absolute;
  top: 0;
  right: 0;
  left: 0;
  height: 5.2rem;
  background-position: center;
  background-size: cover;
  pointer-events: none;
  -webkit-mask-image: linear-gradient(#000 42%, transparent);
  mask-image: linear-gradient(#000 42%, transparent);
}

.ovy-month--cover .ovy-month-name,
.ovy-month--cover .ovy-days,
.ovy-month--cover .ovy-dates {
  position: relative;
}

.ovy-month--current {
  border-color: color-mix(in srgb, var(--ov-accent) 55%, transparent);
  box-shadow: var(--ov-shadow), inset 0 3px 0 var(--ov-accent);
}

.ovy-month-name {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.5rem;
  width: 100%;
  margin-bottom: 0.35rem;
  padding: 0.15rem 0.35rem;
  border: 0;
  border-radius: 7px;
  background: transparent;
  cursor: pointer;
}

.ovy-month-name:hover,
.ovy-month-name:focus-visible {
  background: var(--ov-hover);
}

.ovy-month-text {
  color: var(--ov-ink) !important;
  font-size: 0.95rem;
  font-weight: 800;
}

.ovy-month--current .ovy-month-text {
  color: var(--ov-accent-ink) !important;
}

.ovy-month-sum {
  color: var(--ov-muted) !important;
  font-size: 0.72rem;
  font-weight: 700;
}

.ovy-month--cover .ovy-month-text,
.ovy-month--cover .ovy-month-sum {
  color: #ffffff !important;
  text-shadow: 0 1px 4px rgba(15, 23, 42, 0.8);
}

.ovy-month--cover .ovy-month-name:hover,
.ovy-month--cover .ovy-month-name:focus-visible {
  background: rgba(255, 255, 255, 0.22);
}

.ovy-days {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 3px;
}

.ovy-weekday {
  padding-bottom: 0.1rem;
  color: var(--ov-faint) !important;
  font-size: 0.64rem;
  font-weight: 800;
  text-align: center;
}

.ovy-day {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  aspect-ratio: 1;
  min-width: 0;
  padding: 0;
  border: 0;
  border-radius: 7px;
  background: var(--heat, transparent);
  cursor: pointer;
  transition: transform 0.12s ease, box-shadow 0.12s ease;
}

.ovy-day:hover {
  box-shadow: inset 0 0 0 1.5px var(--ov-soft);
  transform: scale(1.08);
}

.ovy-day-number {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: min(1.5rem, 86%);
  aspect-ratio: 1;
  border-radius: 999px;
  color: var(--ov-ink) !important;
  font-size: 0.74rem;
  font-weight: 700;
  line-height: 1;
}

.ovy-day--weekend .ovy-day-number {
  color: var(--ov-muted) !important;
}

// Shading: green (the colour of work) for hours. Events take the colour of the entry
// instead (below).
.ovy-heat-events-0,
.ovy-heat-hours-0 {
  --heat: var(--ov-well);
}

@for $level from 1 through 4 {
  .ovy-heat-hours-#{$level} {
    --heat: var(--ov-work-#{$level});
  }
}

.ovy-swatch {
  background: var(--heat);
}

.ovy-heat-hours-3 .ovy-day-number {
  color: var(--ov-heat-ink-3) !important;
}

.ovy-heat-hours-4 .ovy-day-number {
  color: var(--ov-heat-ink-4) !important;
}

// A day off: Feiertag or holiday.
.ovy-day--off {
  box-shadow: inset 0 0 0 1.5px var(--ov-off);
}

.ovy-day--off.ovy-heat-events-0,
.ovy-day--off.ovy-heat-hours-0 {
  --heat: var(--ov-off-soft);
}

.ovy-day--off.ovy-heat-events-0 .ovy-day-number,
.ovy-day--off.ovy-heat-hours-0 .ovy-day-number {
  color: var(--ov-off) !important;
}

// An all-day entry: the day in its calendar's colour, softened so the number stays readable
// in the light and the dark styles. Its days in one week join up into a band.
.ovy-day.ovy-day--event {
  --heat: color-mix(in srgb, var(--event-color) var(--ov-event-tint), var(--ov-tint-base));
}

.ovy-day.ovy-day--event .ovy-day-number {
  color: var(--ov-ink) !important;
  font-weight: 800;
}

// An own entry: fuller than the calendars' entries, so the year shows it first.
.ovy-day.ovy-day--life {
  --heat: color-mix(in srgb, var(--event-color) 70%, var(--ov-tint-base));
}

.ovy-day--join-left {
  margin-left: -3px;
  border-top-left-radius: 0;
  border-bottom-left-radius: 0;
}

.ovy-day--join-right {
  border-top-right-radius: 0;
  border-bottom-right-radius: 0;
}

// An own entry with a photo: the photo shows through its days, with light numbers.
.ovy-photo {
  min-width: 0;
  border-radius: 7px;
  background-position: center;
  background-size: cover;
  pointer-events: none;
}

.ovy-day.ovy-day--photo {
  --heat: transparent;
}

.ovy-day.ovy-day--life.ovy-day--photo:not(.ovy-day--today) .ovy-day-number {
  color: #ffffff !important;
  text-shadow: 0 0 3px rgba(15, 23, 42, 0.95), 0 1px 2px rgba(15, 23, 42, 0.8);
}

// The dates of a month worth knowing, under its days.
.ovy-dates--none {
  display: none;
}

.ovy-dates {
  display: grid;
  gap: 1px;
  margin: 0.5rem 0 0;
  padding: 0.4rem 0 0;
  border-top: 1px solid var(--ov-line);
  list-style: none;
}

.ovy-date {
  display: grid;
  grid-template-columns: 2.6rem minmax(0, 1fr);
  align-items: baseline;
  gap: 0.35rem;
  width: 100%;
  padding: 0.08rem 0.3rem;
  border: 0;
  border-left: 3px solid var(--date-color, var(--ov-off));
  border-radius: 4px;
  background: transparent;
  font-size: 0.72rem;
  line-height: 1.35;
  text-align: left;
  cursor: pointer;
}

.ovy-date:hover,
.ovy-date:focus-visible {
  background: var(--ov-hover);
}

.ovy-date-days {
  color: var(--ov-soft) !important;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}

.ovy-date-title {
  overflow: hidden;
  color: var(--ov-ink) !important;
  font-weight: 700;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ovy-date--life .ovy-date-title {
  font-weight: 800;
}

.ovy-date--holiday .ovy-date-title,
.ovy-date--feiertag .ovy-date-title {
  color: var(--ov-off) !important;
}

.ovy-date--more {
  display: block;
  border-left-color: transparent;
  color: var(--ov-muted) !important;
  font-weight: 750;
}

// Stretched to the window's edge (see .ov-layout--fit in views/Calendar.vue): the months
// share the height, and their days grow with it.
.ov-layout--fit .ovy {
  grid-template-rows: auto minmax(0, 1fr);
}

.ov-layout--fit .ovy-grid {
  grid-auto-rows: 1fr;
}

.ov-layout--fit .ovy-month {
  display: flex;
  flex-direction: column;
}

// Every month gets six weeks' room and the same room for its dates (--date-lines), so the
// days are the same size in all twelve.
.ov-layout--fit .ovy-days {
  flex: 1 1 auto;
  grid-template-rows: auto repeat(6, minmax(1.3rem, 1fr));
}

.ov-layout--fit .ovy-dates {
  display: grid;
  flex: 0 0 auto;
  align-content: start;
  min-height: calc(var(--date-lines) * 1.2rem + 0.95rem);
}

.ov-layout--fit .ovy-day {
  aspect-ratio: auto;
}

.ov-layout--fit .ovy-day-number {
  width: 1.35rem;
}

.ovy-day--today .ovy-day-number {
  background: var(--ov-today);
  color: #ffffff !important;
  font-weight: 800;
}

.ovy-day--selected,
.ovy-day--selected:hover {
  box-shadow: 0 0 0 2px var(--ov-panel-solid), 0 0 0 4px var(--ov-ink);
  z-index: 1;
}

// Marked for a new entry.
.ovy-day.ovy-day--marked {
  --heat: color-mix(in srgb, var(--ov-life) 45%, var(--ov-tint-base));

  box-shadow: 0 0 0 2px var(--ov-life);
  z-index: 1;
}

.ovy-day-dot {
  position: absolute;
  bottom: 2px;
  width: 0.28rem;
  height: 0.28rem;
  border-radius: 999px;
  background: var(--ov-todo);
  box-shadow: 0 0 0 1px var(--ov-panel-solid);
}

@media (max-width: 575.98px) {
  .ovy-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.5rem;
  }

  .ovy-month {
    padding: 0.5rem 0.4rem 0.55rem;
  }

  .ovy-days {
    gap: 2px;
  }

  .ovy-day {
    border-radius: 5px;
  }

  .ovy-day-number {
    font-size: 0.62rem;
  }

  .ovy-key {
    margin-left: 0.35rem;
  }
}
</style>
