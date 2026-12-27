<template lang="pug">
//- The whole year: twelve small months, each day shaded by how full it is.
div.ovy
  div.ovy-bar
    div.ovy-legend(aria-hidden="true")
      span.ovy-legend-text Less
      span.ovy-swatch(v-for="level in 5" :key="level" :class="'ovy-heat-' + shade + '-' + (level - 1)")
      span.ovy-legend-text More
      span.ovy-key
        span.ovy-key-off
        span.ovy-legend-text Day off
      span.ovy-key
        span.ovy-key-dot
        span.ovy-legend-text Todo due
    b-button-group(size="sm" aria-label="Shade the days by")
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
      :class="{ 'ovy-month--current': month.isCurrent }"
    )
      button.ovy-month-name(type="button" :title="'Open ' + month.long" @click="$emit('open-month', month.date)")
        span.ovy-month-text {{ month.name }}
        span.ovy-month-sum(v-if="month.sum") {{ month.sum }}
      div.ovy-days
        span.ovy-weekday(v-for="(letter, index) in weekdays" :key="'wd-' + index") {{ letter }}
        template(v-for="cell in month.cells")
          button.ovy-day(
            v-if="cell.inMonth"
            :key="cell.date"
            type="button"
            :class="cell.classes"
            :title="cell.title"
            :aria-label="cell.title"
            :aria-current="cell.isToday ? 'date' : null"
            :aria-pressed="cell.date === selected ? 'true' : 'false'"
            @click="$emit('select', cell.date)"
            @dblclick="$emit('open-month', cell.date)"
          )
            span.ovy-day-number {{ cell.number }}
            span.ovy-day-dot(v-if="cell.todos > 0" aria-hidden="true")
          span.ovy-gap(v-else :key="month.date + cell.date" aria-hidden="true")
</template>

<script lang="ts">
import moment from 'moment';
import type { PropType } from 'vue';
import { durationLabel, heatLevel, monthWeeks, OverviewDay } from '~/util/calendarOverview';

const DATE_FORMAT = 'YYYY-MM-DD';

export default {
  name: 'CalendarYear',
  props: {
    // The first day of each month.
    months: { type: Array as PropType<string[]>, required: true },
    days: { type: Object as PropType<Record<string, OverviewDay>>, required: true },
    // Minutes worked per day.
    worked: { type: Object as PropType<Record<string, number>>, required: true },
    shade: { type: String as PropType<'plans' | 'hours'>, required: true },
    selected: { type: String, required: true },
    today: { type: String, required: true },
  },
  data() {
    return {
      weekdays: ['M', 'T', 'W', 'T', 'F', 'S', 'S'],
      shadeOptions: [
        { value: 'plans', text: 'Plans', title: 'Shade each day by the time blocked on it' },
        { value: 'hours', text: 'Hours', title: 'Shade each day by the hours worked on it' },
      ],
    };
  },
  computed: {
    cards() {
      return (this.months as string[]).map(first => {
        const value = moment(first, DATE_FORMAT);
        const cells = monthWeeks(first)
          .flatMap(week => week.days)
          .map(cell => (cell.inMonth ? this.cell(cell.date) : { date: cell.date, inMonth: false }));
        const minutes = cells.reduce((total, cell) => total + (cell.inMonth ? cell.minutes : 0), 0);
        return {
          date: first,
          name: value.format('MMMM'),
          long: value.format('MMMM YYYY'),
          isCurrent: first.slice(0, 7) === this.today.slice(0, 7),
          sum: minutes > 0 ? durationLabel(Math.round(minutes / 60) * 60 || minutes) : '',
          cells,
        };
      });
    },
  },
  methods: {
    cell(date: string) {
      const day = this.days[date] as OverviewDay | undefined;
      const value = moment(date, DATE_FORMAT);
      const planned = day ? day.plannedMinutes : 0;
      const worked = this.worked[date] || 0;
      const minutes = this.shade === 'hours' ? worked : planned;
      const weekend = value.isoWeekday() >= 6;
      const off = Boolean(day && (day.holiday || (day.feiertag && !weekend)));
      const todos = day ? day.items.filter(item => item.kind === 'todo').length : 0;
      const entries = day ? day.items.length - todos : 0;
      const isToday = date === this.today;
      const parts = [
        value.format('ddd, MMM D'),
        day && day.feiertag,
        day && day.holiday && 'Holiday',
        planned > 0 && `${durationLabel(planned)} planned`,
        worked > 0 && `${durationLabel(worked)} worked`,
        entries > 0 && `${entries} ${entries === 1 ? 'entry' : 'entries'}`,
        todos > 0 && `${todos} ${todos === 1 ? 'todo' : 'todos'} due`,
      ];
      return {
        date,
        inMonth: true,
        number: value.date(),
        minutes,
        todos,
        isToday,
        title: parts.filter(Boolean).join(' · '),
        classes: [
          `ovy-heat-${this.shade}-${heatLevel(minutes)}`,
          {
            'ovy-day--today': isToday,
            'ovy-day--selected': date === this.selected,
            'ovy-day--off': off,
            'ovy-day--weekend': weekend,
          },
        ],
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

// Shading: blue for plans, green (the colour of work) for hours.
.ovy-heat-plans-0,
.ovy-heat-hours-0 {
  --heat: var(--ov-well);
}

@for $level from 1 through 4 {
  .ovy-heat-plans-#{$level} {
    --heat: var(--ov-plan-#{$level});
  }

  .ovy-heat-hours-#{$level} {
    --heat: var(--ov-work-#{$level});
  }
}

.ovy-swatch {
  background: var(--heat);
}

.ovy-heat-plans-3 .ovy-day-number,
.ovy-heat-hours-3 .ovy-day-number {
  color: var(--ov-heat-ink-3) !important;
}

.ovy-heat-plans-4 .ovy-day-number,
.ovy-heat-hours-4 .ovy-day-number {
  color: var(--ov-heat-ink-4) !important;
}

// A day off: Feiertag or holiday.
.ovy-day--off {
  box-shadow: inset 0 0 0 1.5px var(--ov-off);
}

.ovy-day--off.ovy-heat-plans-0,
.ovy-day--off.ovy-heat-hours-0 {
  --heat: var(--ov-off-soft);
}

.ovy-day--off.ovy-heat-plans-0 .ovy-day-number,
.ovy-day--off.ovy-heat-hours-0 .ovy-day-number {
  color: var(--ov-off) !important;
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
