<template lang="pug">
//- The picked day: everything on it, and the way to Time Blocking to plan it.
section.ovd(aria-live="polite" :aria-label="longDate")
  div.ovd-head
    span.ovd-number(:class="{ 'ovd-number--today': isToday }") {{ dayNumber }}
    div.ovd-date
      span.ovd-weekday {{ weekday }}
      span.ovd-month {{ monthYear }}
  div.ovd-badges(v-if="badges.length > 0")
    span.ovd-badge(v-for="badge in badges" :key="badge.text" :class="'ovd-badge--' + badge.tone") {{ badge.text }}

  div.ovd-tiles(v-if="day.plannedMinutes > 0 || worked > 0")
    div.ovd-tile.ovd-tile--plan(v-if="day.plannedMinutes > 0")
      span.ovd-tile-value {{ duration(day.plannedMinutes) }}
      span.ovd-tile-label Planned
    div.ovd-tile.ovd-tile--work(v-if="worked > 0")
      span.ovd-tile-value {{ duration(worked) }}
      span.ovd-tile-label Worked

  ul.ovd-list(v-if="day.items.length > 0")
    li.ovd-item(
      v-for="item in day.items"
      :key="item.key"
      :class="['ovd-item--' + item.kind, { 'ovd-item--done': item.done }]"
      :style="{ '--item-color': item.color }"
    )
      span.ovd-item-icon(:title="kindLabel(item)")
        icon(:name="kindIcon(item)" scale="0.72")
      span.ovd-item-body
        span.ovd-item-title {{ item.title }}
        span.ovd-item-meta
          icon.ovd-item-repeat(v-if="item.repeating" name="redo" scale="0.55")
          | {{ meta(item) }}
  p.ovd-empty(v-else) {{ emptyText }}

  router-link.ovd-open(:to="{ path: '/time-blocking', query: { date: day.date } }")
    icon(name="calendar-week" scale="0.85")
    span.ovd-open-text {{ day.date < today ? 'Open in Time Blocking' : 'Plan this day' }}
    icon.ovd-open-arrow(name="chevron-right" scale="0.7")
</template>

<script lang="ts">
import 'vue-awesome/icons/calendar';
import 'vue-awesome/icons/calendar-week';
import 'vue-awesome/icons/check';
import 'vue-awesome/icons/chevron-right';
import 'vue-awesome/icons/clock';
import 'vue-awesome/icons/redo';
import 'vue-awesome/icons/tasks';
import moment from 'moment';
import type { PropType } from 'vue';
import {
  durationLabel,
  OverviewDay,
  OverviewItem,
  OverviewItemKind,
} from '~/util/calendarOverview';

const KINDS: Record<OverviewItemKind, { label: string; icon: string }> = {
  block: { label: 'Time block', icon: 'clock' },
  calendar: { label: 'Calendar entry', icon: 'calendar' },
  todo: { label: 'Todo due', icon: 'tasks' },
};

export default {
  name: 'CalendarDayPanel',
  props: {
    day: { type: Object as PropType<OverviewDay>, required: true },
    today: { type: String, required: true },
    // Minutes worked on this day, when known.
    worked: { type: Number, default: 0 },
    loaded: { type: Boolean, default: true },
  },
  computed: {
    value(): moment.Moment {
      return moment(this.day.date, 'YYYY-MM-DD');
    },
    isToday(): boolean {
      return this.day.date === this.today;
    },
    dayNumber(): string {
      return this.value.format('D');
    },
    weekday(): string {
      return this.value.format('dddd');
    },
    monthYear(): string {
      return this.value.format('MMMM YYYY');
    },
    longDate(): string {
      return this.value.format('dddd, MMMM D, YYYY');
    },
    badges(): { text: string; tone: string }[] {
      const badges = [];
      if (this.isToday) badges.push({ text: 'Today', tone: 'today' });
      if (this.day.feiertag) badges.push({ text: this.day.feiertag, tone: 'off' });
      if (this.day.holiday) badges.push({ text: 'Holiday', tone: 'off' });
      if (this.value.isoWeekday() >= 6) badges.push({ text: 'Weekend', tone: 'quiet' });
      badges.push({ text: `Week ${this.value.isoWeek()}`, tone: 'quiet' });
      return badges;
    },
    emptyText(): string {
      if (!this.loaded) return 'Loading…';
      return this.day.date < this.today ? 'Nothing on this day.' : 'Nothing planned yet.';
    },
  },
  methods: {
    duration: durationLabel,
    kindLabel(item: OverviewItem): string {
      return item.done ? 'Todo done' : KINDS[item.kind].label;
    },
    kindIcon(item: OverviewItem): string {
      return item.done ? 'check' : KINDS[item.kind].icon;
    },
    meta(item: OverviewItem): string {
      return [item.time, item.source, item.location].filter(Boolean).join(' · ');
    },
  },
};
</script>

<style lang="scss" scoped>
// Colours come from the page (the --ov- variables on .ov-page, see views/Calendar.vue).
// Text colours are !important: dark.css sets one for every div, span and button.
.ovd {
  display: grid;
  gap: 0.85rem;
  padding: 1rem;
  border: 1px solid var(--ov-panel-line);
  border-radius: 14px;
  background: var(--ov-panel);
  box-shadow: var(--ov-shadow);
  backdrop-filter: var(--ov-blur);
}

.ovd-head {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.ovd-number {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  width: 3.1rem;
  height: 3.1rem;
  border-radius: 14px;
  background: var(--ov-well);
  color: var(--ov-ink) !important;
  font-size: 1.55rem;
  font-weight: 800;
  line-height: 1;
}

.ovd-number--today {
  background: var(--ov-today);
  color: #ffffff !important;
  box-shadow: 0 8px 18px color-mix(in srgb, var(--ov-today) 35%, transparent);
}

.ovd-date {
  display: flex;
  flex-direction: column;
  min-width: 0;
  line-height: 1.2;
}

.ovd-weekday {
  color: var(--ov-ink) !important;
  font-size: 1.1rem;
  font-weight: 800;
}

.ovd-month {
  color: var(--ov-muted) !important;
  font-size: 0.82rem;
  font-weight: 650;
}

.ovd-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem;
}

.ovd-badge {
  padding: 0.14rem 0.5rem;
  border-radius: 999px;
  background: var(--ov-well);
  color: var(--ov-soft) !important;
  font-size: 0.72rem;
  font-weight: 750;
}

.ovd-badge--today {
  background: color-mix(in srgb, var(--ov-today) 16%, transparent);
  color: var(--ov-today-ink) !important;
}

.ovd-badge--off {
  background: var(--ov-off-soft);
  color: var(--ov-off) !important;
}

.ovd-tiles {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(5.5rem, 1fr));
  gap: 0.45rem;
}

.ovd-tile {
  display: flex;
  flex-direction: column;
  padding: 0.5rem 0.6rem;
  border-radius: 10px;
  background: var(--ov-well);
  box-shadow: inset 0 3px 0 var(--tile-color);
}

.ovd-tile--plan {
  --tile-color: var(--ov-plan);
}

.ovd-tile--work {
  --tile-color: var(--ov-work);
}

.ovd-tile-value {
  color: var(--ov-ink) !important;
  font-size: 1.05rem;
  font-weight: 800;
}

.ovd-tile-label {
  color: var(--ov-muted) !important;
  font-size: 0.68rem;
  font-weight: 800;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.ovd-list {
  display: grid;
  gap: 0.35rem;
  max-height: 26rem;
  margin: 0;
  padding: 0;
  overflow-y: auto;
  list-style: none;
}

.ovd-item {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: start;
  gap: 0.55rem;
  padding: 0.45rem 0.55rem;
  border-left: 3px solid var(--item-color);
  border-radius: 8px;
  background: color-mix(in srgb, var(--item-color) var(--ov-tint), var(--ov-tint-base));
}

// Calendar entries are someone else's: striped, as in Time Blocking.
.ovd-item--calendar {
  background: repeating-linear-gradient(
    135deg,
    color-mix(in srgb, var(--item-color) var(--ov-tint), var(--ov-tint-base)) 0 6px,
    color-mix(in srgb, var(--item-color) var(--ov-tint-low), var(--ov-tint-base)) 6px 12px
  );
}

.ovd-item-icon {
  display: inline-flex;
  margin-top: 0.18rem;
  color: var(--item-color) !important;
}

.ovd-item-body {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.ovd-item-title {
  overflow: hidden;
  color: var(--ov-ink) !important;
  font-size: 0.88rem;
  font-weight: 750;
  line-height: 1.25;
  overflow-wrap: anywhere;
}

.ovd-item-meta {
  color: var(--ov-muted) !important;
  font-size: 0.74rem;
  font-weight: 650;
}

.ovd-item-repeat {
  margin-right: 0.25rem;
}

.ovd-empty {
  margin: 0;
  padding: 1.1rem 0.5rem;
  border: 1px dashed var(--ov-line);
  border-radius: 10px;
  color: var(--ov-muted) !important;
  font-size: 0.86rem;
  text-align: center;
}

.ovd-open {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.55rem 0.7rem;
  border-radius: 10px;
  background: var(--ov-accent-soft);
  color: var(--ov-accent-ink) !important;
  font-size: 0.86rem;
  font-weight: 800;
  text-decoration: none;
  transition: background-color 0.15s ease;
}

.ovd-open:hover,
.ovd-open:focus-visible {
  background: color-mix(in srgb, var(--ov-accent) 24%, transparent);
  text-decoration: none;
}

.ovd-open-text {
  flex: 1 1 auto;
  color: inherit !important;
}

.ovd-open-arrow {
  opacity: 0.7;
}
</style>
