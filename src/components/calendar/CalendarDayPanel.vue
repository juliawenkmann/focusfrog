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

  //- The owner's own entries first, each with its photo: a click opens it to change it.
  button.ovd-own(
    v-for="own in ownEntries"
    :key="own.key"
    type="button"
    :class="{ 'ovd-own--photo': own.photo }"
    :style="{ '--item-color': own.color }"
    :title="'Edit ' + own.title"
    @click="$emit('edit', own.ref)"
  )
    img.ovd-own-photo(v-if="own.photo" :src="own.photo" alt="")
    span.ovd-own-text
      span.ovd-own-kind
        icon(:name="own.icon" scale="0.7")
        | {{ own.kind }}
      span.ovd-own-title {{ own.title }}
      span.ovd-own-when {{ own.when }}
      span.ovd-own-notes(v-if="own.notes") {{ own.notes }}
    span.ovd-own-edit(aria-hidden="true")
      icon(name="pen" scale="0.65")

  ul.ovd-list(v-if="otherItems.length > 0")
    li.ovd-item(
      v-for="item in otherItems"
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
  p.ovd-empty(v-else-if="ownEntries.length === 0 && todoItems.length === 0") {{ emptyText }}

  //- The day's todos, apart from the rest, with their own switch: shown or hidden. While
  //- they are hidden the switch stays, also on a day without todos: it is the way back.
  div.ovd-todos(v-if="todoItems.length > 0 || todosHidden")
    button.ovd-todos-head(
      type="button"
      :aria-expanded="todosHidden ? 'false' : 'true'"
      :title="todosHidden ? 'Show the todos' : 'Hide the todos'"
      @click="$emit('todos-hidden', !todosHidden)"
    )
      icon.ovd-todos-icon(name="tasks" scale="0.72")
      span.ovd-todos-title {{ todosTitle }}
      span.ovd-todos-count(v-if="todoItems.length > 0") {{ todoItems.length }}
      span.ovd-todos-switch {{ todosHidden ? 'Show' : 'Hide' }}
    ul.ovd-list(v-if="!todosHidden")
      li.ovd-item(
        v-for="item in todoItems"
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

  button.ovd-add(type="button" @click="$emit('add')")
    icon(name="plus" scale="0.75")
    span.ovd-add-text Add a holiday, trip or event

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
import 'vue-awesome/icons/hiking';
import 'vue-awesome/icons/pen';
import 'vue-awesome/icons/plus';
import 'vue-awesome/icons/redo';
import 'vue-awesome/icons/star';
import 'vue-awesome/icons/tasks';
import 'vue-awesome/icons/umbrella-beach';
import moment from 'moment';
import type { PropType } from 'vue';
import {
  durationLabel,
  OverviewDay,
  OverviewItem,
  OverviewItemKind,
  todosLabel,
} from '~/util/calendarOverview';
import { LifeEvent, lifeEventWhen } from '~/util/lifeEvents';

const KINDS: Record<OverviewItemKind, { label: string; icon: string }> = {
  life: { label: 'Your entry', icon: 'star' },
  block: { label: 'Time block', icon: 'clock' },
  calendar: { label: 'Calendar entry', icon: 'calendar' },
  todo: { label: 'Todo due', icon: 'tasks' },
};

const OWN_ICONS: Record<string, string> = {
  holiday: 'umbrella-beach',
  trip: 'hiking',
  event: 'star',
};

export default {
  name: 'CalendarDayPanel',
  props: {
    day: { type: Object as PropType<OverviewDay>, required: true },
    today: { type: String, required: true },
    // Minutes worked on this day, when known.
    worked: { type: Number, default: 0 },
    loaded: { type: Boolean, default: true },
    // The owner's own entries (for their notes and dates), and their photos' urls by id.
    events: { type: Array as PropType<LifeEvent[]>, default: () => [] },
    photos: { type: Object as PropType<Record<string, string>>, default: () => ({}) },
    // The day's todos are folded away (the switch here says so to the page).
    todosHidden: { type: Boolean, default: false },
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
    ownEntries() {
      return (
        this.day.items
          .filter(item => item.kind === 'life')
          // The longest first, as in the calendar, where it is the day's band.
          .sort((a, b) => b.spanDays - a.spanDays)
          .map(item => {
            const event = (this.events as LifeEvent[]).find(each => each.id === item.ref);
            return {
              key: item.key,
              ref: item.ref,
              title: item.title,
              color: item.color,
              kind: item.source,
              icon: OWN_ICONS[event ? event.kind : 'event'],
              when: [event ? lifeEventWhen(event) : '', item.spanDays > 1 ? item.time : '']
                .filter(Boolean)
                .join(' · '),
              notes: event ? event.notes : '',
              photo: item.photoId ? this.photos[item.photoId] || '' : '',
            };
          })
      );
    },
    otherItems(): OverviewItem[] {
      return this.day.items.filter(item => item.kind !== 'life' && item.kind !== 'todo');
    },
    todoItems(): OverviewItem[] {
      return this.day.items.filter(item => item.kind === 'todo');
    },
    todosTitle(): string {
      return this.todoItems.length > 0 ? todosLabel(this.day.items) : 'Todos hidden';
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

// An own entry: its photo, if it has one, with its name on it.
.ovd-own {
  position: relative;
  display: block;
  width: 100%;
  padding: 0;
  overflow: hidden;
  border: 0;
  border-left: 4px solid var(--item-color);
  border-radius: 12px;
  background: color-mix(in srgb, var(--item-color) var(--ov-tint), var(--ov-tint-base));
  text-align: left;
  cursor: pointer;
  transition: transform 0.12s ease, box-shadow 0.12s ease;
}

.ovd-own:hover,
.ovd-own:focus-visible {
  box-shadow: 0 8px 20px color-mix(in srgb, var(--item-color) 30%, transparent);
  transform: translateY(-1px);
}

.ovd-own--photo {
  border-left: 0;
}

.ovd-own-photo {
  display: block;
  width: 100%;
  aspect-ratio: 16 / 10;
  object-fit: cover;
}

.ovd-own-text {
  display: flex;
  flex-direction: column;
  gap: 0.1rem;
  padding: 0.55rem 2rem 0.6rem 0.65rem;
}

// On a photo the words sit on its lower edge, on a shade that keeps them readable.
.ovd-own--photo .ovd-own-text {
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  padding-top: 1.6rem;
  background: linear-gradient(transparent, rgba(15, 23, 42, 0.78));
}

.ovd-own-kind {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  color: var(--item-color) !important;
  font-size: 0.66rem;
  font-weight: 800;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}

.ovd-own-title {
  color: var(--ov-ink) !important;
  font-size: 1rem;
  font-weight: 800;
  line-height: 1.2;
  overflow-wrap: anywhere;
}

.ovd-own-when,
.ovd-own-notes {
  color: var(--ov-muted) !important;
  font-size: 0.74rem;
  font-weight: 650;
}

.ovd-own-notes {
  display: -webkit-box;
  overflow: hidden;
  white-space: pre-line;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
}

.ovd-own--photo .ovd-own-kind,
.ovd-own--photo .ovd-own-title,
.ovd-own--photo .ovd-own-when,
.ovd-own--photo .ovd-own-notes {
  color: #ffffff !important;
  text-shadow: 0 1px 3px rgba(15, 23, 42, 0.6);
}

.ovd-own-edit {
  position: absolute;
  top: 0.45rem;
  right: 0.45rem;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.5rem;
  height: 1.5rem;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.55);
  color: #ffffff !important;
  opacity: 0;
  transition: opacity 0.12s ease;
}

.ovd-own:hover .ovd-own-edit,
.ovd-own:focus-visible .ovd-own-edit {
  opacity: 1;
}

.ovd-add {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  padding: 0.45rem 0.6rem;
  border: 1px dashed var(--ov-line);
  border-radius: 10px;
  background: transparent;
  color: var(--ov-muted) !important;
  font-size: 0.8rem;
  font-weight: 750;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease;
}

.ovd-add:hover,
.ovd-add:focus-visible {
  border-color: var(--ov-life);
  background: color-mix(in srgb, var(--ov-life) 12%, transparent);
  color: var(--ov-ink) !important;
}

.ovd-add-text {
  color: inherit !important;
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

// The todos' own section: its heading is the switch that folds them away.
.ovd-todos {
  display: grid;
  gap: 0.35rem;
}

.ovd-todos-head {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  width: 100%;
  padding: 0.3rem 0.45rem;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--ov-muted) !important;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.15s ease;
}

.ovd-todos-head:hover,
.ovd-todos-head:focus-visible {
  background: var(--ov-well);
}

.ovd-todos-icon {
  flex: 0 0 auto;
  color: var(--ov-todo) !important;
}

.ovd-todos-title {
  color: var(--ov-soft) !important;
  font-size: 0.72rem;
  font-weight: 800;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}

.ovd-todos-count {
  padding: 0 0.42rem;
  border-radius: 999px;
  background: var(--ov-well);
  color: var(--ov-soft) !important;
  font-size: 0.7rem;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}

.ovd-todos-switch {
  margin-left: auto;
  color: var(--ov-accent-ink) !important;
  font-size: 0.72rem;
  font-weight: 800;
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
