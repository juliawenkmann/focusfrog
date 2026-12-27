<template lang="pug">
div.cal-page
  header.cal-header
    div.cal-title
      h3.mb-0 {{ rangeTitle }}
      span.cal-subtitle {{ rangeSummary }}
    div.cal-toolbar
      b-button-group(size="sm")
        b-button(
          variant="outline-secondary"
          :title="'Previous ' + viewNoun"
          :aria-label="'Previous ' + viewNoun"
          @click="shiftRange(-1)"
        )
          icon(name="chevron-left")
        b-button(:variant="rangeIncludesToday ? 'primary' : 'outline-secondary'" @click="goToday") Today
        b-button(
          variant="outline-secondary"
          :title="'Next ' + viewNoun"
          :aria-label="'Next ' + viewNoun"
          @click="shiftRange(1)"
        )
          icon(name="chevron-right")
      b-button-group(size="sm" aria-label="Calendar view")
        b-button(
          v-for="option in viewOptions"
          :key="option.value"
          :variant="viewMode === option.value ? 'primary' : 'outline-secondary'"
          :aria-pressed="viewMode === option.value ? 'true' : 'false'"
          @click="setViewMode(option.value)"
        ) {{ option.text }}
      b-button(
        size="sm"
        :variant="todoTrayOpen ? 'secondary' : 'outline-secondary'"
        :aria-pressed="todoTrayOpen ? 'true' : 'false'"
        :title="todoTrayOpen ? 'Hide todos' : 'Plan todos'"
        @click="toggleTodoTray"
      )
        icon.mr-1(name="tasks")
        | Todos
      b-button(
        size="sm"
        :variant="sidebarOpen ? 'outline-secondary' : 'secondary'"
        :aria-pressed="sidebarOpen ? 'true' : 'false'"
        :title="sidebarOpen ? 'Hide sidebar' : 'Show sidebar'"
        :aria-label="sidebarOpen ? 'Hide sidebar' : 'Show sidebar'"
        @click="toggleSidebar"
      )
        icon(name="columns")
      b-button(size="sm" variant="primary" @click="openNewBlock()")
        icon.mr-1(name="plus")
        | New block

  div.cal-layout(
    ref="layout"
    :class="{ 'cal-layout--wide': !sidebarOpen, 'cal-layout--fit': fitHeight > 0 }"
    :style="fitHeight > 0 ? { height: fitHeight + 'px' } : null"
  )
    aside.cal-sidebar(v-if="sidebarOpen")
      section.cal-panel.cal-month
        div.cal-month-head
          button.cal-icon-button(type="button" aria-label="Previous month" @click="shiftMonth(-1)")
            icon(name="chevron-left")
          strong {{ monthLabel }}
          button.cal-icon-button(type="button" aria-label="Next month" @click="shiftMonth(1)")
            icon(name="chevron-right")
        div.cal-month-grid
          span.cal-month-weekday(v-for="(day, index) in weekdayInitials" :key="'wd-' + index") {{ day }}
          button.cal-month-day(
            v-for="day in monthDays"
            :key="day.date"
            type="button"
            :class="{ 'cal-month-day--outside': !day.inMonth, 'cal-month-day--today': day.isToday, 'cal-month-day--in-range': day.inRange }"
            :aria-label="day.label"
            :aria-current="day.isToday ? 'date' : null"
            @click="focusOn(day.date)"
          )
            span {{ day.dayNumber }}
            span.cal-month-dot(v-if="day.hasBlocks" aria-hidden="true")

      section.cal-panel
        div.cal-panel-label {{ statsLabel }}
        div.cal-stats
          div.cal-stat.cal-stat--total
            span Planned
            strong {{ durationLabel(plannedMinutes) }}
          div.cal-stat.cal-stat--blocks
            span Blocks
            strong {{ rangeOccurrences.length }}

      section.cal-panel
        div.cal-panel-label
          | Projects
          button.cal-text-button(v-if="hiddenProjects.length > 0" type="button" @click="showAllProjects") Show all
        div.cal-category-list
          button.cal-category(
            v-for="option in projectFilterOptions"
            :key="option.value"
            type="button"
            :class="{ 'cal-category--hidden': hiddenProjects.includes(option.value) }"
            :style="{ '--block-color': option.color }"
            :aria-pressed="hiddenProjects.includes(option.value) ? 'false' : 'true'"
            :title="hiddenProjects.includes(option.value) ? 'Show ' + option.text : 'Hide ' + option.text"
            @click="toggleProject(option.value)"
          )
            span.cal-category-swatch
            span.cal-category-name {{ option.text }}
            span.cal-category-hours {{ option.minutes ? durationLabel(option.minutes) : '' }}

      //- The Mac's calendars (Apple Calendar: iCloud, Google, Exchange, ...), shown read only.
      section.cal-panel(v-if="calendarFeed")
        div.cal-panel-label
          | Calendars
          button.cal-text-button(
            v-if="hiddenCalendars.length > 0 && calendarFeed.status === 'granted'"
            type="button"
            @click="showAllCalendars"
          ) Show all
        div.cal-category-list(v-if="calendarFeed.status === 'granted' && calendarFeed.calendars.length")
          button.cal-category(
            v-for="calendar in calendarFeed.calendars"
            :key="calendar.id"
            type="button"
            :class="{ 'cal-category--hidden': hiddenCalendars.includes(calendar.id) }"
            :style="{ '--block-color': calendar.color }"
            :aria-pressed="hiddenCalendars.includes(calendar.id) ? 'false' : 'true'"
            :title="(hiddenCalendars.includes(calendar.id) ? 'Show ' : 'Hide ') + calendar.title + (calendar.source ? ' (' + calendar.source + ')' : '')"
            @click="toggleCalendar(calendar.id)"
          )
            span.cal-category-swatch
            span.cal-calendar-name
              span.cal-category-name {{ calendar.title }}
              small.cal-calendar-source(v-if="calendar.source") {{ calendar.source }}
        p.cal-calendar-note(v-else-if="calendarFeed.status === 'granted'") This Mac has no calendars.
        p.cal-calendar-note(v-else-if="calendarFeed.status === 'denied'")
          | FocusFrog may not read your calendars. Allow “FocusFrog Calendar” in System Settings → Privacy & Security → Calendars.
        p.cal-calendar-note(v-else)
          | Waiting for your calendars. Open FocusFrog from the Dock, and allow calendar access when macOS asks.

      section.cal-panel
        div.cal-panel-label Quick blocks
        div.cal-template-list
          button.cal-template(
            v-for="template in templates"
            :key="template.key"
            type="button"
            :style="{ '--block-color': inboxColor }"
            :title="'Add ' + template.title + ' on ' + focusLabel"
            @click="applyTemplate(template)"
          )
            span.cal-category-swatch
            span.cal-template-name {{ template.title }}
            small {{ template.start }}–{{ template.end }}

    div.cal-main
      //- Todos to plan: a category, then the todo. Drag one onto the calendar, or tap it and
      //- then a time (the way to go on the phone).
      section.cal-panel.cal-todo-tray(v-if="todoTrayOpen" aria-label="Todos to plan")
        div.cal-todo-cats(role="tablist" aria-label="Todo categories")
          button.cal-todo-cat(
            v-for="category in todoCategories"
            :key="category.id"
            type="button"
            role="tab"
            :aria-selected="activeTodoCategory.id === category.id ? 'true' : 'false'"
            :class="{ 'cal-todo-cat--active': activeTodoCategory.id === category.id }"
            :style="{ '--todo-color': category.color }"
            @click="selectTodoCategory(category.id)"
          )
            span.cal-todo-cat-dot
            span {{ category.label }}
            span.cal-todo-cat-count {{ category.todos.length }}
        div.cal-todo-cards(v-if="activeTodoCategory.todos.length > 0")
          button.cal-todo-card(
            v-for="todo in activeTodoCategory.todos"
            :key="todo.id"
            type="button"
            :class="{ 'cal-todo-card--placing': placingTodo && placingTodo.id === todo.id, 'cal-todo-card--scheduled': todoSchedule[todo.id] }"
            :style="{ '--todo-color': todoColor(todo) }"
            :title="'Drag onto the calendar, or tap and then tap a time: ' + todo.title"
            @pointerdown="startTodoDrag(todo, $event)"
          )
            span.cal-todo-card-title {{ todo.title }}
            span.cal-todo-card-meta(v-if="todoSchedule[todo.id]")
              icon(name="check" scale="0.6")
              | {{ todoSchedule[todo.id] }}
            span.cal-todo-card-meta(v-else-if="todo.dueDate") Due {{ dueLabel(todo) }}
        div.cal-todo-empty(v-else-if="todosLoaded") {{ emptyTodoText }}
      div.cal-placing(v-if="placingTodo" role="status")
        span.cal-placing-text
          | Tap a time for
          strong {{ placingTodo.title }}
        b-button(size="sm" variant="primary" type="button" @click="placeInNextFreeSlot") Next free slot
        b-button(size="sm" variant="outline-secondary" type="button" @click="cancelPlacing") Cancel
      main.cal-panel.cal-board
        div.cal-scroll(ref="scroll" @scroll.passive="handleStripScroll")
          div.cal-head-row(:style="gridStyle")
            div.cal-corner
            div.cal-strip-pad
            div.cal-day-head(
              v-for="day in columnDays"
              :key="'head-' + day.date"
              :class="{ 'cal-day-head--today': day.isToday, 'cal-day-head--weekend': day.isWeekend, 'cal-day--behind': day.isBehind }"
            )
              button.cal-day-head-button(
                type="button"
                :title="viewMode === 'day' ? day.long : 'Open ' + day.long"
                @click="openDay(day.date)"
              )
                span.cal-day-weekday {{ day.weekday }}
                span.cal-day-number {{ day.dayNumber }}
              span.cal-day-load(v-if="day.plannedMinutes > 0") {{ durationLabel(day.plannedMinutes) }}
              //- All-day entries of the Mac's calendars: two, then how many more.
              div.cal-day-allday(v-if="allDayByDate[day.date] && allDayByDate[day.date].length")
                span.cal-allday-chip(
                  v-for="entry in allDayByDate[day.date].slice(0, 2)"
                  :key="entry.id"
                  :style="calendarColors(entry)"
                  :title="calendarEntryLabel(entry, day.date)"
                ) {{ entry.title || 'Busy' }}
                span.cal-allday-more(
                  v-if="allDayByDate[day.date].length > 2"
                  :title="moreAllDayLabel(day.date)"
                ) +{{ allDayByDate[day.date].length - 2 }} more
            div.cal-strip-pad
          div.cal-body-row(:style="gridStyle")
            div.cal-rail(ref="rail" :style="{ height: scheduleHeight + 'px' }")
              span.cal-rail-label(
                v-for="tick in hourTicks"
                :key="tick.minute"
                :style="{ top: minuteTop(tick.minute) }"
              ) {{ tick.label }}
            div.cal-strip-pad
            div.cal-column(
              v-for="day in columnDays"
              :key="'col-' + day.date"
              ref="dayColumns"
              :data-date="day.date"
              :class="{ 'cal-column--today': day.isToday, 'cal-column--weekend': day.isWeekend, 'cal-day--behind': day.isBehind }"
              :style="{ height: scheduleHeight + 'px' }"
              @pointerdown="startCreate(day.date, $event)"
            )
              div.cal-selection(
                v-if="drag && drag.mode === 'create' && drag.date === day.date"
                :style="rangeStyle(drag.startMinute, drag.endMinute)"
              )
                span {{ minutesToTime(drag.startMinute) }}–{{ minutesToTime(drag.endMinute) }}
              //- The Mac's calendar entries, read only: blocks can still be made over them.
              div.cal-event.cal-event--calendar(
                v-for="item in dayLayouts[day.date].calendar"
                :key="'calendar-' + item.key"
                :class="calendarEventClass(item)"
                :style="calendarEventStyle(item)"
                :title="calendarEntryLabel(item.entry, day.date)"
                role="note"
                :aria-label="'Calendar: ' + calendarEntryLabel(item.entry, day.date)"
              )
                span.cal-event-title {{ item.entry.title || 'Busy' }}
                span.cal-event-time
                  icon(name="calendar" scale="0.55")
                  | {{ calendarTimeLabel(item.entry, day.date) }}
                span.cal-event-notes(v-if="item.entry.location") {{ item.entry.location }}
              button.cal-event(
                v-for="item in dayLayouts[day.date].blocks"
                :key="item.key"
                type="button"
                :class="eventClass(item)"
                :style="eventStyle(item)"
                :aria-label="eventAriaLabel(item)"
                @pointerdown.stop="startMove(item, $event)"
                @click.stop="handleEventClick(item)"
              )
                span.cal-event-title {{ item.block.title }}
                span.cal-event-time
                  icon.cal-event-repeat(v-if="isRepeating(item.block)" name="redo" scale="0.55")
                  | {{ eventTimeLabel(item) }}
                span.cal-event-notes(v-if="item.block.notes") {{ item.block.notes }}
                span.cal-event-resize(
                  aria-hidden="true"
                  title="Drag to change the end time"
                  @pointerdown.stop="startResize(item, $event)"
                )
              div.cal-event.cal-event--ghost(
                v-if="ghost && ghost.date === day.date"
                :style="ghost.style"
                aria-hidden="true"
              )
                span.cal-event-title {{ ghost.title }}
                span.cal-event-time {{ minutesToTime(ghost.startMinute) }}–{{ minutesToTime(ghost.endMinute) }}
              div.cal-now(v-if="day.isToday" :style="{ top: minuteTop(nowMinute) }" aria-hidden="true")
            div.cal-strip-pad
        p.cal-hint
          | Drag on the calendar to block time · drag a todo from above onto it · drag a block to move it, its bottom edge to resize · scroll sideways or ← → to browse, T for today

  div.cal-todo-drag-chip(
    v-if="todoDragChip"
    :style="{ left: todoDragChip.x + 'px', top: todoDragChip.y + 'px', '--todo-color': todoDragChip.color }"
    aria-hidden="true"
  ) {{ todoDragChip.title }}

  b-modal(
    id="cal-block-editor"
    v-model="editorOpen"
    :title="editingId ? 'Edit block' : 'New block'"
    centered
    hide-footer
    @shown="focusEditorTitle"
    @hidden="resetEditor"
  )
    b-form.cal-editor(@submit.prevent="saveDraft")
      b-form-group(label="Title" label-for="cal-block-title")
        b-form-input#cal-block-title(
          ref="titleInput"
          v-model.trim="draft.title"
          placeholder="Write intro, gym, dinner..."
          autocomplete="off"
        )
      b-form-group(label="Project (optional)" label-for="cal-block-project")
        div.cal-project-field
          b-form-select#cal-block-project(v-model="draft.projectId" :options="projectSelectOptions")
          b-button(
            variant="outline-secondary"
            type="button"
            :aria-expanded="creatingProject ? 'true' : 'false'"
            @click="toggleProjectComposer"
          )
            icon.mr-1(name="plus")
            | Project
        div.cal-project-composer(v-if="creatingProject")
          b-form-input(
            v-model.trim="newProjectName"
            autofocus
            placeholder="Project name"
            autocomplete="off"
            aria-label="Project name"
            @keydown.enter.stop.prevent="createProject"
          )
          div.cal-project-colors(role="group" aria-label="Project color")
            button.cal-project-color(
              v-for="color in projectColors"
              :key="'project-color-' + color"
              type="button"
              :class="{ 'cal-project-color--active': newProjectColor === color }"
              :style="{ background: color }"
              :aria-label="'Use color ' + color"
              :aria-pressed="newProjectColor === color ? 'true' : 'false'"
              @click="newProjectColor = color"
            )
          b-button(
            size="sm"
            variant="primary"
            type="button"
            :disabled="!newProjectName || savingProject"
            @click="createProject"
          ) Create
      div.cal-editor-grid
        b-form-group(:label="draft.repeat === 'none' ? 'Date' : 'Starts on'" label-for="cal-block-date")
          b-form-input#cal-block-date(v-model="draft.date" type="date" @input="syncRepeatDays")
        b-form-group(label="Start" label-for="cal-block-start")
          b-form-input#cal-block-start(v-model="draft.start" type="time" step="300")
        b-form-group(label="End" label-for="cal-block-end")
          b-form-input#cal-block-end(v-model="draft.end" type="time" step="300")
      div.cal-validation(v-if="draft.title && !draftTimesValid") End time has to be after the start time.
      b-form-group(label="Repeat" label-for="cal-block-repeat")
        b-form-select#cal-block-repeat(v-model="draft.repeat" :options="repeatOptions")
      div.cal-weekday-picker(
        v-if="draft.repeat === 'weekly' || draft.repeat === 'biweekly'"
        role="group"
        aria-label="Repeat on"
      )
        button.cal-weekday(
          v-for="day in weekdayChoices"
          :key="'repeat-' + day.value"
          type="button"
          :class="{ 'cal-weekday--active': draft.repeatDays.includes(day.value) }"
          :aria-pressed="draft.repeatDays.includes(day.value) ? 'true' : 'false'"
          :aria-label="day.long"
          @click="toggleRepeatDay(day.value)"
        ) {{ day.short }}
      div.cal-repeat-end(v-if="draft.repeat !== 'none'")
        b-form-checkbox(v-model="draftHasEnd" switch) Ends on a date
        b-form-input(
          v-if="draftHasEnd"
          v-model="draft.repeatUntil"
          type="date"
          size="sm"
          :min="draft.date"
          aria-label="Last day of the repeat"
        )
      b-form-group(label="Notes" label-for="cal-block-notes")
        b-form-textarea#cal-block-notes(v-model.trim="draft.notes" rows="2")
      div.cal-editor-note(v-if="editingSeries")
        icon(name="redo" scale="0.75")
        span Changes apply to every event in this series.
      div.cal-editor-actions
        b-button(type="submit" variant="primary" :disabled="!canSaveDraft || savingProject") {{ editingId ? 'Save' : 'Add block' }}
        b-button(variant="outline-secondary" type="button" @click="editorOpen = false") Cancel
        span.cal-editor-spacer
        b-button(
          v-if="editingId && editingSeries"
          variant="outline-danger"
          type="button"
          @click="deleteOccurrence"
        ) Delete this event
        b-button(v-if="editingId" variant="outline-danger" type="button" @click="deleteEditingBlock")
          icon.mr-1(name="trash")
          | {{ editingSeries ? 'Delete series' : 'Delete' }}
</template>

<script lang="ts">
import 'vue-awesome/icons/calendar';
import 'vue-awesome/icons/check';
import 'vue-awesome/icons/chevron-left';
import 'vue-awesome/icons/chevron-right';
import 'vue-awesome/icons/columns';
import 'vue-awesome/icons/plus';
import 'vue-awesome/icons/redo';
import 'vue-awesome/icons/tasks';
import 'vue-awesome/icons/trash';
import moment from 'moment';
import {
  loadStoredValue,
  onStoredValueChange,
  peekStoredValue,
  saveStoredValue,
} from '~/util/focusfrogStorage';
import {
  blockProjectId,
  DayPlan,
  firstFreeSlot,
  isWorkArea,
  nextScheduled,
  normalizePlannableTodos,
  planCategories,
  PlanCategory,
  PlannableTodo,
  scheduledLabel,
  TODO_BLOCK_MINUTES,
} from '~/util/todoPlanning';
import {
  INBOX_PROJECT_COLOR,
  nextProjectColor,
  normalizeTodoProjects,
  projectNamed,
  TODO_PROJECT_COLORS,
} from '~/util/todoProjects';
import type { TodoProject } from '~/util/todoProjects';
import { weekdayFeiertag } from '~/util/timeOff';
import { IS_CLOUD_BUILD } from '~/sync/config';
import { macServerOnThisMac } from '~/sync/macBridge';
import {
  allDayEntriesOn,
  CalendarEntry,
  CalendarFeed,
  CalendarInfo,
  CalendarOccurrence,
  calendarTimeLabel,
  normalizeCalendarFeed,
  timedCalendarOccurrences,
} from '~/util/calendarEntries';
import {
  addDays,
  daysBetween,
  drawnRange,
  firstVisibleIndex,
  fitDayWidth,
  STRIP_DAYS,
  STRIP_DAYS_BACK,
} from '~/util/dayStrip';
import {
  BlockOccurrence,
  DAY_MINUTES,
  describeRepeat,
  endTimeToMinutes,
  isoWeekday,
  isRepeating,
  isValidDate,
  layoutDay,
  minutesToTime,
  occurrencesForDates,
  occursOn,
  PositionedOccurrence,
  REPEAT_RULES,
  RepeatRule,
  shiftSeries,
  TIME_BLOCK_TYPES,
  TimeBlock,
  timeToMinutes,
} from '~/util/calendarBlocks';

type ViewMode = 'day' | '3day' | 'week';
const VIEW_DAY_COUNT: Record<ViewMode, number> = { day: 1, '3day': 3, week: 7 };
// The narrowest a day gets, in pixels: on a phone a week then shows part of itself.
const MIN_DAY_WIDTH: Record<ViewMode, number> = { day: 144, '3day': 80, week: 106 };

interface TimeBlockDraft {
  title: string;
  // '' for the Inbox (no project), as on the Todos page.
  projectId: string;
  date: string;
  start: string;
  end: string;
  notes: string;
  repeat: RepeatRule;
  repeatDays: number[];
  repeatUntil: string;
}

interface TimeBlockTemplate {
  key: string;
  title: string;
  start: string;
  end: string;
  notes: string;
}

interface DragState {
  // place: a tap that puts the picked todo there (a swipe that scrolls does not).
  mode: 'create' | 'move' | 'resize' | 'todo' | 'place';
  moved: boolean;
  startX: number;
  startY: number;
  date: string;
  anchorMinute: number;
  startMinute: number;
  endMinute: number;
  occurrence: BlockOccurrence | null;
  // A todo being dragged onto the calendar: where the pointer is, and whether it is over it.
  todo?: PlannableTodo;
  clientX?: number;
  clientY?: number;
  over?: boolean;
  // Edge scrolling starts only once the pointer was well inside the calendar, so coming in
  // over its top edge does not scroll it.
  scrollArmed?: boolean;
}

const TIME_BLOCK_STORAGE_KEY = 'focusfrog.timeBlocks.v1';
const TIME_BLOCK_SERVER_KEY = 'timeBlocks';
const VIEW_STORAGE_KEY = 'focusfrog.timeBlocks.view';
const HIDDEN_PROJECTS_STORAGE_KEY = 'focusfrog.timeBlocks.hiddenProjects';
const HIDDEN_CALENDARS_STORAGE_KEY = 'focusfrog.timeBlocks.hiddenCalendars';
// Calendar entries are asked for around the days on screen, and again every minute.
const CALENDAR_DAYS_BEFORE = 30;
const CALENDAR_DAYS_AFTER = 60;
const CALENDAR_REFRESH_MS = 60 * 1000;
// The filter's key for blocks without a project.
const INBOX_KEY = 'inbox';
const SIDEBAR_STORAGE_KEY = 'focusfrog.timeBlocks.sidebar';
const TODO_TRAY_STORAGE_KEY = 'focusfrog.timeBlocks.todoTray';
const TODO_CATEGORY_STORAGE_KEY = 'focusfrog.timeBlocks.todoCategory';
// Near the top or bottom of the calendar, a dragged todo scrolls it.
const AUTOSCROLL_EDGE = 48;
// Below this the calendar is not fitted into the window (the page scrolls as before).
const MIN_FIT_HEIGHT = 420;
const FIT_MIN_WIDTH = 961;
const HOUR_HEIGHT = 52;
const SNAP_MINUTES = 15;
const DRAG_THRESHOLD = 4;
const DATE_FORMAT = 'YYYY-MM-DD';

const WEEKDAYS = [
  { value: 1, short: 'Mo', long: 'Monday' },
  { value: 2, short: 'Tu', long: 'Tuesday' },
  { value: 3, short: 'We', long: 'Wednesday' },
  { value: 4, short: 'Th', long: 'Thursday' },
  { value: 5, short: 'Fr', long: 'Friday' },
  { value: 6, short: 'Sa', long: 'Saturday' },
  { value: 7, short: 'Su', long: 'Sunday' },
];

function today(): string {
  return moment().format(DATE_FORMAT);
}

function blankDraft(date = today()): TimeBlockDraft {
  return {
    title: '',
    projectId: '',
    date,
    start: '09:00',
    end: '10:00',
    notes: '',
    repeat: 'none',
    repeatDays: [isoWeekday(date)],
    repeatUntil: '',
  };
}

function inputTime(time: string): string {
  return time === '24:00' ? '00:00' : time;
}

// A block's colours: those of its project, the Inbox's grey without one.
function blockColors(projectColor: string) {
  const color = projectColor || INBOX_PROJECT_COLOR;
  return {
    '--block-color': color,
    '--block-soft': `color-mix(in srgb, ${color} 16%, transparent)`,
  };
}

function snap(minute: number, step = SNAP_MINUTES): number {
  return Math.round(minute / step) * step;
}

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

function initialViewMode(): ViewMode {
  const saved = readPreference(VIEW_STORAGE_KEY);
  if (saved === 'day' || saved === '3day' || saved === 'week') return saved;
  return typeof window !== 'undefined' && window.innerWidth < 720 ? 'day' : 'week';
}

function initialSidebarOpen(): boolean {
  const saved = readPreference(SIDEBAR_STORAGE_KEY);
  if (saved === 'open' || saved === 'closed') return saved === 'open';
  return typeof window === 'undefined' || window.innerWidth >= 1200;
}

// Ids saved under `key`: the projects (and INBOX_KEY) or calendars that are hidden.
function savedIdList(key: string): string[] {
  try {
    const saved = JSON.parse(readPreference(key) || '[]');
    return Array.isArray(saved) ? saved.filter(id => typeof id === 'string') : [];
  } catch (err) {
    return [];
  }
}

// Where this page asks for the Mac's calendar entries: its own server on the Mac, or (the
// hosted page) FocusFrog's server on this Mac. None on a phone.
function calendarSource(): string | null {
  if (!IS_CLOUD_BUILD) return '/focusfrog-calendar';
  const server = macServerOnThisMac();
  return server ? `${server}/focusfrog-calendar` : null;
}

type LaidOut<T> = T & { column: number; columns: number };
type LayoutItem =
  | (BlockOccurrence & { kind: 'block' })
  | (CalendarOccurrence & { kind: 'calendar' });

export default {
  name: 'TimeBlocking',
  data() {
    return {
      blocks: [] as TimeBlock[],
      // The strip of days: its first day, the day index at the left edge (today when the page
      // opens), and the width the days share.
      stripStart: addDays(today(), -STRIP_DAYS_BACK),
      firstIndex: STRIP_DAYS_BACK,
      stripWidth: 0,
      // On a wide window: the height that fits the calendar into it (0: not fitted).
      fitHeight: 0,
      // Where the arrows last sent the strip, so quick presses add up.
      scrollTarget: null as { index: number; until: number } | null,
      stripObserver: null as ResizeObserver | null,
      monthDate: moment().startOf('month').format(DATE_FORMAT),
      viewMode: initialViewMode() as ViewMode,
      hiddenProjects: savedIdList(HIDDEN_PROJECTS_STORAGE_KEY),
      // The Mac's calendar entries around the days on screen (null: none here, as on a
      // phone), and the days they were asked for.
      calendarFeed: null as CalendarFeed | null,
      calendarRange: null as { from: string; to: string } | null,
      calendarRequest: 0,
      calendarTimer: 0,
      hiddenCalendars: savedIdList(HIDDEN_CALENDARS_STORAGE_KEY),
      sidebarOpen: initialSidebarOpen(),
      draft: blankDraft(),
      draftHasEnd: false,
      editingId: '',
      editingDate: '',
      // The project the editor showed when it opened: a save writes the project only when
      // it was changed, so one not loaded (yet) is never overwritten with none.
      editingProjectId: '',
      editorOpen: false,
      // Making a project from the block editor, as from the todo form.
      creatingProject: false,
      savingProject: false,
      newProjectName: '',
      newProjectColor: TODO_PROJECT_COLORS[0] as string,
      projectColors: [...TODO_PROJECT_COLORS] as string[],
      inboxColor: INBOX_PROJECT_COLOR,
      drag: null as DragState | null,
      suppressClick: false,
      // Todos to plan (read only: the Todos page keeps them).
      todos: [] as PlannableTodo[],
      todosLoaded: false,
      todoProjects: [] as TodoProject[],
      dayPlan: null as DayPlan | null,
      todoTrayOpen: readPreference(TODO_TRAY_STORAGE_KEY) !== 'closed',
      todoCategoryId: readPreference(TODO_CATEGORY_STORAGE_KEY) || 'plan',
      // A todo tapped in the tray, waiting for a tap on the calendar.
      placingTodo: null as PlannableTodo | null,
      // The block just made from a todo, briefly highlighted.
      placedBlockId: '',
      nowTick: Date.now(),
      nowTimer: 0,
      viewOptions: [
        { value: 'day', text: 'Day' },
        { value: '3day', text: '3 days' },
        { value: 'week', text: 'Week' },
      ],
      weekdayChoices: WEEKDAYS,
      weekdayInitials: WEEKDAYS.map(day => day.short.charAt(0)),
      // A title and a time; the project is picked in the editor.
      templates: [
        {
          key: 'deep-morning',
          title: 'Deep work',
          start: '09:00',
          end: '11:00',
          notes: 'One important thing, no context switching.',
        },
        {
          key: 'lunch',
          title: 'Lunch',
          start: '12:30',
          end: '13:30',
          notes: '',
        },
      ] as TimeBlockTemplate[],
    };
  },
  computed: {
    scheduleHeight(): number {
      return 24 * HOUR_HEIGHT;
    },
    dayCount(): number {
      return VIEW_DAY_COUNT[this.viewMode as ViewMode];
    },
    dayWidth(): number {
      return fitDayWidth(this.stripWidth, this.dayCount, MIN_DAY_WIDTH[this.viewMode as ViewMode]);
    },
    // The days in view, the leftmost first.
    rangeDates(): string[] {
      return Array.from({ length: this.dayCount }, (_value, index) =>
        addDays(this.stripStart, this.firstIndex + index)
      );
    },
    focusDate(): string {
      return this.rangeDates[0];
    },
    drawn(): { start: number; end: number } {
      return drawnRange(this.firstIndex, this.dayCount);
    },
    // The days drawn: those in view and some on each side, ready to scroll in.
    drawnDates(): string[] {
      const { start, end } = this.drawn;
      return Array.from({ length: end - start }, (_value, index) =>
        addDays(this.stripStart, start + index)
      );
    },
    columnDays() {
      const todayDate = today();
      return this.drawnDates.map((date, index) => {
        const value = moment(date, DATE_FORMAT);
        return {
          date,
          // Scrolled past, under the (see-through) hour rail.
          isBehind: this.drawn.start + index < this.firstIndex,
          weekday: value.format('ddd'),
          dayNumber: value.format('D'),
          long: value.format('dddd, MMM D'),
          isToday: date === todayDate,
          isWeekend: value.isoWeekday() >= 6,
          plannedMinutes: (this.occurrencesByDate[date] || []).reduce(
            (total, item) => total + (item.endMinute - item.startMinute),
            0
          ),
        };
      });
    },
    // The rail, the days before those drawn, the drawn days, the days after them.
    gridStyle() {
      const width = this.dayWidth;
      const { start, end } = this.drawn;
      return {
        gridTemplateColumns: `3.4rem ${start * width}px repeat(${end - start}, ${width}px) ${
          (STRIP_DAYS - end) * width
        }px`,
      };
    },
    rangeIncludesToday(): boolean {
      return this.rangeDates.includes(today());
    },
    viewNoun(): string {
      if (this.viewMode === 'day') return 'day';
      return this.viewMode === 'week' ? '7 days' : '3 days';
    },
    rangeTitle(): string {
      const first = moment(this.rangeDates[0], DATE_FORMAT);
      const last = moment(this.rangeDates[this.rangeDates.length - 1], DATE_FORMAT);
      if (this.viewMode === 'day') return first.format('dddd, MMM D');
      if (first.isSame(last, 'month'))
        return `${first.format('MMM D')} – ${last.format('D, YYYY')}`;
      if (first.isSame(last, 'year')) {
        return `${first.format('MMM D')} – ${last.format('MMM D, YYYY')}`;
      }
      return `${first.format('MMM D, YYYY')} – ${last.format('MMM D, YYYY')}`;
    },
    rangeSummary(): string {
      const count = this.rangeOccurrences.length;
      if (count === 0) return 'Nothing planned yet — drag on the calendar to block time.';
      return `${count} block${count === 1 ? '' : 's'}, ${this.durationLabel(
        this.plannedMinutes
      )} planned`;
    },
    statsLabel(): string {
      if (this.viewMode === 'day') return this.rangeIncludesToday ? 'Today' : 'This day';
      return this.viewMode === 'week' ? 'These 7 days' : 'These 3 days';
    },
    focusLabel(): string {
      return moment(this.focusDate, DATE_FORMAT).format('ddd, MMM D');
    },
    allRangeOccurrences(): BlockOccurrence[] {
      return occurrencesForDates(this.blocks, this.rangeDates);
    },
    rangeOccurrences(): BlockOccurrence[] {
      return this.allRangeOccurrences.filter(item => this.isShown(item.block));
    },
    occurrencesByDate(): Record<string, BlockOccurrence[]> {
      const byDate: Record<string, BlockOccurrence[]> = {};
      this.drawnDates.forEach(date => {
        byDate[date] = [];
      });
      occurrencesForDates(this.blocks, this.drawnDates)
        .filter(item => this.isShown(item.block))
        .forEach(item => byDate[item.date].push(item));
      return byDate;
    },
    calendarsById(): Record<string, CalendarInfo> {
      const calendars = (this.calendarFeed as CalendarFeed | null)?.calendars || [];
      return Object.fromEntries(calendars.map(calendar => [calendar.id, calendar]));
    },
    // The entries of the calendars that are not hidden.
    shownCalendarEntries(): CalendarEntry[] {
      const feed = this.calendarFeed as CalendarFeed | null;
      if (!feed) return [];
      return feed.events.filter(entry => !this.hiddenCalendars.includes(entry.calendarId));
    },
    allDayByDate(): Record<string, CalendarEntry[]> {
      return Object.fromEntries(
        this.drawnDates.map(date => [date, allDayEntriesOn(this.shownCalendarEntries, date)])
      );
    },
    // Each drawn day's blocks and timed calendar entries, laid out side by side together.
    dayLayouts(): Record<
      string,
      { blocks: PositionedOccurrence[]; calendar: LaidOut<CalendarOccurrence>[] }
    > {
      const calendarByDate: Record<string, CalendarOccurrence[]> = {};
      timedCalendarOccurrences(this.shownCalendarEntries, this.drawnDates).forEach(item => {
        (calendarByDate[item.date] = calendarByDate[item.date] || []).push(item);
      });
      const layouts = {};
      Object.entries(this.occurrencesByDate).forEach(([date, items]) => {
        const laidOut = layoutDay<LayoutItem>([
          ...(items as BlockOccurrence[]).map(item => ({ ...item, kind: 'block' as const })),
          ...(calendarByDate[date] || []).map(item => ({ ...item, kind: 'calendar' as const })),
        ]);
        layouts[date] = {
          blocks: laidOut.filter(item => item.kind === 'block'),
          calendar: laidOut.filter(item => item.kind === 'calendar'),
        };
      });
      return layouts;
    },
    plannedMinutes(): number {
      return this.sumMinutes(this.rangeOccurrences);
    },
    projectIds(): Set<string> {
      return new Set((this.todoProjects as TodoProject[]).map(project => project.id));
    },
    projectsById(): Record<string, TodoProject> {
      return Object.fromEntries(
        (this.todoProjects as TodoProject[]).map(project => [project.id, project])
      );
    },
    // The same choice as on the todo form.
    projectSelectOptions() {
      return [
        { value: '', text: 'Inbox (no project)' },
        ...(this.todoProjects as TodoProject[]).map(project => ({
          value: project.id,
          text: project.name,
        })),
      ];
    },
    // Every project and the Inbox, with the hours planned for each in view.
    projectFilterOptions() {
      const minutes: Record<string, number> = {};
      (this.allRangeOccurrences as BlockOccurrence[]).forEach(item => {
        const key = this.blockFilterKey(item.block);
        minutes[key] = (minutes[key] || 0) + (item.endMinute - item.startMinute);
      });
      return [
        ...(this.todoProjects as TodoProject[]).map(project => ({
          value: project.id,
          text: project.name,
          color: project.color,
        })),
        { value: INBOX_KEY, text: 'Inbox', color: INBOX_PROJECT_COLOR },
      ].map(option => ({ ...option, minutes: minutes[option.value] || 0 }));
    },
    monthLabel(): string {
      return moment(this.monthDate, DATE_FORMAT).format('MMMM YYYY');
    },
    monthDays() {
      const month = moment(this.monthDate, DATE_FORMAT);
      const start = month.clone().startOf('isoWeek');
      const todayDate = today();
      const range = new Set(this.rangeDates);
      return Array.from({ length: 42 }, (_value, index) => {
        const value = start.clone().add(index, 'days');
        const date = value.format(DATE_FORMAT);
        return {
          date,
          dayNumber: value.format('D'),
          label: value.format('dddd, MMMM D'),
          inMonth: value.isSame(month, 'month'),
          isToday: date === todayDate,
          inRange: range.has(date),
          hasBlocks: this.blocks.some(block => this.isShown(block) && occursOn(block, date)),
        };
      });
    },
    hourTicks() {
      return Array.from({ length: 23 }, (_value, index) => ({
        minute: (index + 1) * 60,
        label: `${String(index + 1).padStart(2, '0')}:00`,
      }));
    },
    nowMinute(): number {
      void this.nowTick;
      const now = moment();
      return now.hours() * 60 + now.minutes();
    },
    repeatOptions() {
      const date = moment(this.draft.date, DATE_FORMAT);
      const labels: Record<RepeatRule, string> = {
        none: 'Does not repeat',
        daily: 'Every day',
        weekdays: 'Every weekday (Mon–Fri)',
        weekly: 'Weekly',
        biweekly: 'Every 2 weeks',
        monthly: date.isValid() ? `Monthly on day ${date.date()}` : 'Monthly',
      };
      return REPEAT_RULES.map(value => ({ value, text: labels[value] }));
    },
    editingBlock(): TimeBlock | null {
      return this.blocks.find(block => block.id === this.editingId) || null;
    },
    editingSeries(): boolean {
      return Boolean(this.editingBlock && isRepeating(this.editingBlock));
    },
    draftTimesValid(): boolean {
      const start = timeToMinutes(this.draft.start);
      const end = endTimeToMinutes(this.draft.end === '00:00' ? '24:00' : this.draft.end);
      return Number.isFinite(start) && Number.isFinite(end) && end > start;
    },
    canSaveDraft(): boolean {
      const repeatDaysOk =
        !['weekly', 'biweekly'].includes(this.draft.repeat) || this.draft.repeatDays.length > 0;
      return Boolean(
        this.draft.title && isValidDate(this.draft.date) && this.draftTimesValid && repeatDaysOk
      );
    },
    todoCategories(): PlanCategory[] {
      return planCategories(this.todos, this.todoProjects, this.dayPlan, today());
    },
    // The chosen category; today's plan falls back to all todos when it is empty.
    activeTodoCategory(): PlanCategory {
      const categories = this.todoCategories as PlanCategory[];
      const chosen = categories.find(category => category.id === this.todoCategoryId);
      if (chosen && (chosen.todos.length > 0 || chosen.id !== 'plan')) return chosen;
      return categories.find(category => category.id === 'all') as PlanCategory;
    },
    emptyTodoText(): string {
      return this.todos.length === 0
        ? 'No todos yet. Add some on the Todos page.'
        : 'Nothing open here.';
    },
    // When each todo is next on the calendar.
    todoSchedule(): Record<string, string> {
      const schedule: Record<string, string> = {};
      (this.todos as PlannableTodo[]).forEach(todo => {
        const slot = nextScheduled(this.blocks, todo.id, today());
        if (slot) schedule[todo.id] = scheduledLabel(slot, today());
      });
      return schedule;
    },
    todosById(): Record<string, PlannableTodo> {
      return Object.fromEntries((this.todos as PlannableTodo[]).map(todo => [todo.id, todo]));
    },
    todoDragChip() {
      const drag = this.drag as DragState | null;
      if (!drag || drag.mode !== 'todo' || !drag.moved || drag.over || !drag.todo) return null;
      return {
        title: drag.todo.title,
        color: this.todoColor(drag.todo),
        x: drag.clientX,
        y: drag.clientY,
      };
    },
    ghost() {
      const drag = this.drag as DragState | null;
      if (drag && drag.mode === 'todo' && drag.moved && drag.over && drag.todo) {
        return {
          date: drag.date,
          title: drag.todo.title,
          startMinute: drag.startMinute,
          endMinute: drag.endMinute,
          style: {
            ...this.rangeStyle(drag.startMinute, drag.endMinute),
            ...blockColors(this.projectColor(drag.todo)),
          },
        };
      }
      if (!drag || drag.mode !== 'move' || !drag.moved || !drag.occurrence) return null;
      const block = drag.occurrence.block;
      return {
        date: drag.date,
        title: block.title,
        startMinute: drag.startMinute,
        endMinute: drag.endMinute,
        style: {
          ...this.rangeStyle(drag.startMinute, drag.endMinute),
          ...blockColors(this.blockProjectColor(block)),
        },
      };
    },
  },
  watch: {
    focusDate(date: string) {
      this.monthDate = moment(date, DATE_FORMAT).startOf('month').format(DATE_FORMAT);
      void this.loadCalendar();
    },
    'draft.repeat'(repeat: RepeatRule) {
      // Turning a series into a single event keeps the occurrence that was clicked.
      if (repeat === 'none' && this.editingSeries && this.editingDate) {
        this.draft.date = this.editingDate;
      }
    },
  },
  mounted() {
    this.loadBlocks();
    void this.loadServerBlocks();
    this.$once(
      'hook:beforeDestroy',
      onStoredValueChange(TIME_BLOCK_SERVER_KEY, this.applyCloudBlocks)
    );
    void this.loadTodoSources();
    for (const key of ['todos', 'todoProjects', 'todoDayPlan'] as const) {
      this.$once(
        'hook:beforeDestroy',
        onStoredValueChange(key, () => void this.loadTodoSources())
      );
    }
    this.nowTimer = window.setInterval(() => {
      this.nowTick = Date.now();
    }, 60 * 1000);
    void this.loadCalendar(true);
    this.calendarTimer = window.setInterval(
      () => void this.loadCalendar(true),
      CALENDAR_REFRESH_MS
    );
    window.addEventListener('focus', this.refreshCalendar);
    window.addEventListener('keydown', this.handleKeydown);
    this.measureStrip();
    if (typeof ResizeObserver !== 'undefined') {
      this.stripObserver = new ResizeObserver(() => this.measureStrip());
      this.stripObserver.observe(this.$refs.scroll as HTMLElement);
    }
    window.addEventListener('resize', this.fitToWindow);
    this.$nextTick(() => {
      this.fitToWindow();
      this.scrollToIndex(this.firstIndex);
      // A day picked on the Calendar page (#/time-blocking?date=2026-12-25) opens here.
      const linkedDate = this.$route?.query.date;
      if (isValidDate(linkedDate)) this.focusOn(linkedDate);
      this.scrollToWorkingHours();
    });
  },
  beforeDestroy() {
    if (this.nowTimer) window.clearInterval(this.nowTimer);
    if (this.calendarTimer) window.clearInterval(this.calendarTimer);
    window.removeEventListener('focus', this.refreshCalendar);
    window.removeEventListener('resize', this.fitToWindow);
    this.stripObserver?.disconnect();
    window.removeEventListener('keydown', this.handleKeydown);
    this.stopDragListeners();
  },
  methods: {
    isRepeating,
    minutesToTime,
    // The cloud's copy replaces this page's while signed in (see focusfrogStorage).
    applyCloudBlocks(value: unknown) {
      const blocks = (Array.isArray(value) ? value : []).map(block => this.normalizeBlock(block));
      if (JSON.stringify(blocks) === JSON.stringify(this.blocks)) return;
      this.blocks = blocks;
      this.saveBlocks();
    },
    async loadServerBlocks() {
      const stored = await loadStoredValue(TIME_BLOCK_SERVER_KEY);
      if (stored.fromCloud) {
        this.applyCloudBlocks(stored.value);
        return;
      }
      const serverBlocks = stored.value;
      if (Array.isArray(serverBlocks) && serverBlocks.length > 0) {
        const merged = this.mergeBlocks(
          this.blocks,
          serverBlocks.map(block => this.normalizeBlock(block))
        );
        if (JSON.stringify(merged) !== JSON.stringify(this.blocks)) {
          this.blocks = merged;
          this.saveBlocks(false);
        }
      } else if (this.blocks.length > 0) {
        void saveStoredValue(TIME_BLOCK_SERVER_KEY, this.blocks);
      }
    },
    loadBlocks() {
      if (typeof localStorage === 'undefined') return;
      try {
        const raw = localStorage.getItem(TIME_BLOCK_STORAGE_KEY);
        this.blocks = raw ? JSON.parse(raw).map(block => this.normalizeBlock(block)) : [];
      } catch (err) {
        console.error('Could not load time blocks:', err);
        this.blocks = [];
      }
    },
    saveBlocks(syncServer = true) {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(TIME_BLOCK_STORAGE_KEY, JSON.stringify(this.blocks));
      }
      if (syncServer) void saveStoredValue(TIME_BLOCK_SERVER_KEY, this.blocks);
    },
    normalizeBlock(block): TimeBlock {
      const date = isValidDate(block?.date) ? block.date : today();
      const start = Number.isFinite(timeToMinutes(block?.start)) ? block.start : '09:00';
      const fallbackEnd = minutesToTime(Math.min(DAY_MINUTES, timeToMinutes(start) + 60));
      const end =
        endTimeToMinutes(block?.end) > timeToMinutes(start) ? (block.end as string) : fallbackEnd;
      const repeat: RepeatRule = REPEAT_RULES.includes(block?.repeat) ? block.repeat : 'none';
      const repeatDays = Array.isArray(block?.repeatDays)
        ? Array.from(
            new Set<number>(
              block.repeatDays.filter(day => Number.isInteger(day) && day >= 1 && day <= 7)
            )
          ).sort((a, b) => a - b)
        : [];
      return {
        id: typeof block?.id === 'string' ? block.id : `block-${Date.now()}`,
        title: typeof block?.title === 'string' && block.title ? block.title : 'Untitled block',
        type: TIME_BLOCK_TYPES.includes(block?.type) ? block.type : 'work',
        date,
        start,
        end,
        notes: typeof block?.notes === 'string' ? block.notes : '',
        repeat,
        repeatDays,
        repeatUntil: repeat !== 'none' && isValidDate(block?.repeatUntil) ? block.repeatUntil : '',
        skipDates: Array.isArray(block?.skipDates) ? block.skipDates.filter(isValidDate) : [],
        // Only blocks planned from a todo carry the link.
        ...(typeof block?.todoId === 'string' && block.todoId ? { todoId: block.todoId } : {}),
        // Only blocks that were given a project (or none, '') in the editor carry one.
        ...(typeof block?.projectId === 'string' ? { projectId: block.projectId } : {}),
        createdAt: typeof block?.createdAt === 'string' ? block.createdAt : moment().toISOString(),
        updatedAt: typeof block?.updatedAt === 'string' ? block.updatedAt : moment().toISOString(),
      };
    },
    mergeBlocks(localBlocks: TimeBlock[], serverBlocks: TimeBlock[]): TimeBlock[] {
      const byId = new Map<string, TimeBlock>();
      const score = (block: TimeBlock) => moment(block.updatedAt || block.createdAt || 0).valueOf();
      [...serverBlocks, ...localBlocks].forEach(block => {
        const normalized = this.normalizeBlock(block);
        const existing = byId.get(normalized.id);
        if (!existing || score(normalized) >= score(existing)) {
          byId.set(normalized.id, normalized);
        }
      });
      return Array.from(byId.values()).sort((a, b) => {
        if (a.date !== b.date) return a.date.localeCompare(b.date);
        return timeToMinutes(a.start) - timeToMinutes(b.start);
      });
    },
    updateBlock(blockId: string, changes: Partial<TimeBlock>) {
      const now = moment().toISOString();
      this.blocks = this.blocks.map(block =>
        block.id === blockId ? this.normalizeBlock({ ...block, ...changes, updatedAt: now }) : block
      );
    },
    newBlockId(): string {
      return `time-block-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    },
    sumMinutes(items: BlockOccurrence[]): number {
      return items.reduce((total, item) => total + (item.endMinute - item.startMinute), 0);
    },

    // Navigation: the days are one strip that scrolls sideways (see util/dayStrip).
    setViewMode(mode: ViewMode, date = this.focusDate) {
      this.viewMode = mode;
      writePreference(VIEW_STORAGE_KEY, mode);
      this.$nextTick(() => {
        this.focusOn(date);
        this.scrollToWorkingHours();
      });
    },
    shiftRange(direction: number) {
      // Quick presses add up, also while the strip is still gliding.
      const target = this.scrollTarget as { index: number; until: number } | null;
      const from = target && target.until > Date.now() ? target.index : this.firstIndex;
      this.scrollToIndex(from + direction * this.dayCount, true);
    },
    goToday() {
      this.focusOn(today(), true);
      this.$nextTick(() => this.scrollToWorkingHours());
    },
    // Puts a day at the left edge. A day off the strip lays the strip out around it.
    focusOn(date: string, smooth = false) {
      const index = daysBetween(this.stripStart, date);
      if (index >= 0 && index <= STRIP_DAYS - this.dayCount) {
        this.scrollToIndex(index, smooth);
        return;
      }
      this.stripStart = addDays(date, -STRIP_DAYS_BACK);
      this.firstIndex = STRIP_DAYS_BACK;
      this.$nextTick(() => this.scrollToIndex(STRIP_DAYS_BACK));
    },
    scrollToIndex(index: number, smooth = false) {
      const target = Math.max(0, Math.min(STRIP_DAYS - this.dayCount, index));
      const scroller = this.$refs.scroll as HTMLElement | undefined;
      // Gliding is for short hops; far jumps go there at once.
      // (the days drawn reach a week past those in view).
      const glide = smooth && Math.abs(target - this.firstIndex) <= 7;
      this.scrollTarget = { index: target, until: Date.now() + 1000 };
      if (glide) {
        scroller?.scrollTo({ left: target * this.dayWidth, behavior: 'smooth' });
        return;
      }
      // Draw the days there first: scrolling to where nothing is drawn would snap back.
      this.firstIndex = target;
      this.$nextTick(() => scroller?.scrollTo({ left: target * this.dayWidth }));
    },
    // The scroll position is the truth for which days are in view; set only when it changes,
    // so scrolling does not redraw the calendar on every frame.
    handleStripScroll() {
      const scroller = this.$refs.scroll as HTMLElement | undefined;
      if (!scroller || !this.stripWidth) return;
      const index = firstVisibleIndex(scroller.scrollLeft, this.dayWidth, this.dayCount);
      if (index !== this.firstIndex) this.firstIndex = index;
    },
    // The days share the scroller's width next to the hour rail; when that changes, the day at
    // the left edge stays there.
    measureStrip() {
      const scroller = this.$refs.scroll as HTMLElement | undefined;
      const rail = this.$refs.rail as HTMLElement | undefined;
      if (!scroller) return;
      const width = scroller.clientWidth - (rail?.offsetWidth || 54);
      if (width <= 0 || width === this.stripWidth) return;
      this.stripWidth = width;
      this.$nextTick(() => this.scrollToIndex(this.firstIndex));
    },
    // On a wide window the calendar fills it below the header, so the page itself does not
    // scroll: only the calendar (and the sidebar, if it is longer) does.
    fitToWindow() {
      const layout = this.$refs.layout as HTMLElement | undefined;
      if (!layout || window.innerWidth < FIT_MIN_WIDTH) {
        this.fitHeight = 0;
        return;
      }
      // The page's own space below the calendar: paddings and margins up to the window.
      let below = parseFloat(getComputedStyle(layout).marginBottom) || 0;
      for (let node = layout.parentElement; node; node = node.parentElement) {
        const style = getComputedStyle(node);
        below +=
          (parseFloat(style.paddingBottom) || 0) +
          (parseFloat(style.borderBottomWidth) || 0) +
          (parseFloat(style.marginBottom) || 0);
      }
      const layoutTop = layout.getBoundingClientRect().top + window.scrollY;
      const height = Math.floor(window.innerHeight - layoutTop - below);
      this.fitHeight = height >= MIN_FIT_HEIGHT ? height : 0;
    },
    openDay(date: string) {
      if (this.viewMode === 'day') {
        this.openNewBlock({ date });
        return;
      }
      this.setViewMode('day', date);
    },
    shiftMonth(direction: number) {
      this.monthDate = moment(this.monthDate, DATE_FORMAT)
        .add(direction, 'months')
        .format(DATE_FORMAT);
    },
    scrollToWorkingHours() {
      const scroller = this.$refs.scroll as HTMLElement | undefined;
      if (!scroller) return;
      const hour = this.rangeIncludesToday ? Math.max(0, Math.floor(this.nowMinute / 60) - 2) : 7;
      scroller.scrollTop = Math.min(hour, 16) * HOUR_HEIGHT;
    },
    handleKeydown(event: KeyboardEvent) {
      if (this.placingTodo && event.key === 'Escape') {
        event.preventDefault();
        this.cancelPlacing();
        return;
      }
      if (this.editorOpen || this.drag || event.metaKey || event.ctrlKey || event.altKey) return;
      if (this.placingTodo) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"], .modal')) return;
      if (event.key === 'ArrowLeft') this.shiftRange(-1);
      else if (event.key === 'ArrowRight') this.shiftRange(1);
      else if (event.key === 't' || event.key === 'T') this.goToday();
      else if (event.key === 'n' || event.key === 'N') this.openNewBlock();
      else return;
      event.preventDefault();
    },

    toggleSidebar() {
      this.sidebarOpen = !this.sidebarOpen;
      writePreference(SIDEBAR_STORAGE_KEY, this.sidebarOpen ? 'open' : 'closed');
    },

    // Projects
    blockProject(block: TimeBlock): string {
      return blockProjectId(block, this.todosById, this.projectIds);
    },
    blockFilterKey(block: TimeBlock): string {
      return this.blockProject(block) || INBOX_KEY;
    },
    isShown(block: TimeBlock): boolean {
      return !this.hiddenProjects.includes(this.blockFilterKey(block));
    },
    toggleProject(key: string) {
      this.hiddenProjects = this.hiddenProjects.includes(key)
        ? this.hiddenProjects.filter(item => item !== key)
        : [...this.hiddenProjects, key];
      writePreference(HIDDEN_PROJECTS_STORAGE_KEY, JSON.stringify(this.hiddenProjects));
    },
    showAllProjects() {
      this.hiddenProjects = [];
      writePreference(HIDDEN_PROJECTS_STORAGE_KEY, '[]');
    },

    // The Mac's calendars: asked for when the page opens, every minute, when the window comes
    // back, and when the days on screen leave what was asked for. Read only, never saved.
    async loadCalendar(force = false) {
      const source = calendarSource();
      if (!source) return;
      const todayDate = today();
      const dates = this.drawnDates as string[];
      const first = dates[0] < todayDate ? dates[0] : todayDate;
      // Also the next weeks: "Next free slot" plans around the entries there.
      const soon = addDays(todayDate, 21);
      const last = dates[dates.length - 1] > soon ? dates[dates.length - 1] : soon;
      const range = this.calendarRange as { from: string; to: string } | null;
      if (!force && range && range.from <= first && last <= range.to) return;
      const from = addDays(first, -CALENDAR_DAYS_BEFORE);
      const to = addDays(last, CALENDAR_DAYS_AFTER);
      const request = ++this.calendarRequest;
      try {
        const response = await fetch(`${source}?from=${from}&to=${to}`, { cache: 'no-store' });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const feed = normalizeCalendarFeed(await response.json());
        if (request !== this.calendarRequest) return;
        this.calendarFeed = feed;
        this.calendarRange = { from, to };
      } catch (error) {
        // No calendars here (FocusFrog's server is not reachable): the last ones stay.
        if (request === this.calendarRequest && !this.calendarFeed) this.calendarRange = null;
      }
    },
    refreshCalendar() {
      void this.loadCalendar(true);
    },
    toggleCalendar(id: string) {
      this.hiddenCalendars = this.hiddenCalendars.includes(id)
        ? this.hiddenCalendars.filter(item => item !== id)
        : [...this.hiddenCalendars, id];
      writePreference(HIDDEN_CALENDARS_STORAGE_KEY, JSON.stringify(this.hiddenCalendars));
    },
    showAllCalendars() {
      this.hiddenCalendars = [];
      writePreference(HIDDEN_CALENDARS_STORAGE_KEY, '[]');
    },
    calendarColor(entry: CalendarEntry): string {
      return this.calendarsById[entry.calendarId]?.color || INBOX_PROJECT_COLOR;
    },
    calendarColors(entry: CalendarEntry) {
      return blockColors(this.calendarColor(entry));
    },
    calendarEntryLabel(entry: CalendarEntry, date: string): string {
      return [
        entry.title || 'Busy',
        calendarTimeLabel(entry, date),
        this.calendarsById[entry.calendarId]?.title,
        entry.location,
        entry.busy ? '' : 'free',
      ]
        .filter(Boolean)
        .join(' · ');
    },
    // The all-day entries that do not fit under the day, one per line.
    moreAllDayLabel(date: string): string {
      return (this.allDayByDate[date] || [])
        .slice(2)
        .map(entry => this.calendarEntryLabel(entry, date))
        .join('\n');
    },
    calendarTimeLabel,
    calendarEventStyle(item: LaidOut<CalendarOccurrence>) {
      const width = 100 / item.columns;
      return {
        ...this.rangeStyle(item.startMinute, item.endMinute),
        left: `calc(${item.column * width}% + 2px)`,
        width: `calc(${width}% - 4px)`,
        ...this.calendarColors(item.entry),
      };
    },
    calendarEventClass(item: LaidOut<CalendarOccurrence>) {
      const duration = item.endMinute - item.startMinute;
      return {
        'cal-event--compact': duration < 45,
        'cal-event--tall': duration >= 90,
        'cal-event--past': this.isPast(item),
        'cal-event--free': !item.entry.busy,
      };
    },
    toggleProjectComposer() {
      this.creatingProject = !this.creatingProject;
      if (this.creatingProject) this.newProjectColor = nextProjectColor(this.todoProjects);
    },
    resetProjectComposer() {
      this.creatingProject = false;
      this.newProjectName = '';
    },
    // A new project, kept with the todo projects (the Todos page shows it too), and picked
    // for the block. A name that is taken picks that project.
    async createProject() {
      const name = this.newProjectName;
      const color = this.newProjectColor;
      if (!name || this.savingProject) return;
      this.savingProject = true;
      try {
        // The newest list, loaded as the page that saves it, so the save adds just the new
        // project and a project made or deleted elsewhere meanwhile stays so.
        const stored = await loadStoredValue('todoProjects');
        const projects = normalizeTodoProjects(stored.value).sort((a, b) =>
          a.name.localeCompare(b.name)
        );
        const result = projectNamed(projects, name, color, moment().toISOString());
        if (!result) return;
        this.todoProjects = result.created
          ? [...projects, result.project].sort((a, b) => a.name.localeCompare(b.name))
          : projects;
        if (result.created) void saveStoredValue('todoProjects', this.todoProjects);
        this.draft.projectId = result.project.id;
        this.resetProjectComposer();
      } finally {
        this.savingProject = false;
      }
    },

    // Editor
    openNewBlock(prefill: Partial<TimeBlockDraft> = {}) {
      const date = prefill.date || (this.rangeIncludesToday ? today() : this.rangeDates[0]);
      this.editingId = '';
      this.editingDate = '';
      this.draft = { ...blankDraft(date), ...prefill };
      this.draft.end = inputTime(this.draft.end);
      this.draftHasEnd = Boolean(this.draft.repeatUntil);
      this.editorOpen = true;
    },
    applyTemplate(template: TimeBlockTemplate) {
      const date = this.focusDate;
      this.openNewBlock({
        title: template.title,
        date,
        start: template.start,
        end: template.end,
        notes: template.notes,
      });
    },
    editOccurrence(item: BlockOccurrence) {
      const block = item.block;
      this.editingId = block.id;
      this.editingDate = item.date;
      this.editingProjectId = this.blockProject(block);
      this.draft = {
        title: block.title,
        projectId: this.editingProjectId,
        date: block.date,
        start: block.start,
        end: inputTime(block.end),
        notes: block.notes,
        repeat: block.repeat,
        repeatDays: block.repeatDays.length > 0 ? [...block.repeatDays] : [isoWeekday(block.date)],
        repeatUntil: block.repeatUntil,
      };
      this.draftHasEnd = Boolean(block.repeatUntil);
      this.editorOpen = true;
    },
    focusEditorTitle() {
      const input = this.$refs.titleInput as { focus?: () => void } | undefined;
      input?.focus?.();
    },
    resetEditor() {
      this.editingId = '';
      this.editingDate = '';
      this.editingProjectId = '';
      this.resetProjectComposer();
    },
    // Keep a single "weekly on" day in sync with the chosen date.
    syncRepeatDays(date: string) {
      if (isValidDate(date) && this.draft.repeatDays.length <= 1) {
        this.draft.repeatDays = [isoWeekday(date)];
      }
    },
    toggleRepeatDay(day: number) {
      const days = this.draft.repeatDays.includes(day)
        ? this.draft.repeatDays.filter(item => item !== day)
        : [...this.draft.repeatDays, day];
      this.draft.repeatDays = days.sort((a, b) => a - b);
    },
    saveDraft() {
      if (!this.canSaveDraft || this.savingProject) return;
      const now = moment().toISOString();
      const end = this.draft.end === '00:00' ? '24:00' : this.draft.end;
      const usesDays = this.draft.repeat === 'weekly' || this.draft.repeat === 'biweekly';
      const { projectId, ...draft } = this.draft;
      // An edit keeps the block's project unless another was picked: a block from a todo
      // keeps following its todo's.
      const keepProject = Boolean(this.editingBlock) && projectId === this.editingProjectId;
      const fields = {
        ...draft,
        ...(keepProject ? {} : { projectId }),
        end,
        repeatDays: usesDays ? this.draft.repeatDays : [],
        repeatUntil: this.draft.repeat !== 'none' && this.draftHasEnd ? this.draft.repeatUntil : '',
      };
      if (this.editingBlock) {
        this.updateBlock(this.editingBlock.id, fields);
      } else {
        this.blocks = [
          ...this.blocks,
          this.normalizeBlock({
            id: this.newBlockId(),
            ...fields,
            skipDates: [],
            createdAt: now,
            updatedAt: now,
          }),
        ];
      }
      this.saveBlocks();
      if (!this.rangeDates.includes(fields.date) && fields.repeat === 'none') {
        this.focusOn(fields.date);
      }
      this.editorOpen = false;
    },
    deleteOccurrence() {
      const block = this.editingBlock;
      if (!block || !this.editingDate) return;
      this.updateBlock(block.id, { skipDates: [...block.skipDates, this.editingDate] });
      this.saveBlocks();
      this.editorOpen = false;
    },
    async deleteEditingBlock() {
      const block = this.editingBlock;
      if (!block) return;
      if (isRepeating(block)) {
        const confirmed = await this.$bvModal.msgBoxConfirm(
          `Delete every "${block.title}" event? (${describeRepeat(block)})`,
          {
            title: 'Delete series',
            okTitle: 'Delete series',
            okVariant: 'danger',
            cancelTitle: 'Keep',
            centered: true,
          }
        );
        if (!confirmed) return;
      }
      this.blocks = this.blocks.filter(item => item.id !== block.id);
      this.saveBlocks();
      this.editorOpen = false;
    },
    handleEventClick(item: BlockOccurrence) {
      if (this.suppressClick) {
        this.suppressClick = false;
        return;
      }
      this.editOccurrence(item);
    },

    // Dragging: create, move and resize blocks with the pointer.
    minuteAt(clientY: number): number {
      const columns = (this.$refs.dayColumns as HTMLElement[] | undefined) || [];
      const columnTop = columns[0]?.getBoundingClientRect().top ?? 0;
      return ((clientY - columnTop) / HOUR_HEIGHT) * 60;
    },
    dateAt(clientX: number, fallback: string): string {
      // Only the days in view count: the ones scrolled away lie under the rail and outside.
      const scroller = this.$refs.scroll as HTMLElement | undefined;
      const rail = this.$refs.rail as HTMLElement | undefined;
      if (scroller) {
        const box = scroller.getBoundingClientRect();
        if (clientX < box.left + (rail?.offsetWidth || 0)) return this.rangeDates[0];
        if (clientX >= box.right) return this.rangeDates[this.rangeDates.length - 1];
      }
      const columns = (this.$refs.dayColumns as HTMLElement[] | undefined) || [];
      const column = columns.find(item => {
        const rect = item.getBoundingClientRect();
        return clientX >= rect.left && clientX < rect.right;
      });
      return column?.dataset.date || fallback;
    },
    beginDrag(state: DragState) {
      this.drag = state;
      window.addEventListener('pointermove', this.handleDragMove);
      window.addEventListener('pointerup', this.handleDragEnd);
      window.addEventListener('pointercancel', this.cancelDrag);
      window.addEventListener('keydown', this.handleDragKeydown);
    },
    stopDragListeners() {
      window.removeEventListener('pointermove', this.handleDragMove);
      window.removeEventListener('pointerup', this.handleDragEnd);
      window.removeEventListener('pointercancel', this.cancelDrag);
      window.removeEventListener('keydown', this.handleDragKeydown);
    },
    cancelDrag() {
      this.stopDragListeners();
      this.drag = null;
    },
    handleDragKeydown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        this.cancelDrag();
      }
    },
    startCreate(date: string, event: PointerEvent) {
      if (event.button !== 0) return;
      const target = event.target as HTMLElement | null;
      // Calendar entries are only shown: blocks can be made over them.
      if (target?.closest('.cal-event:not(.cal-event--calendar)')) return;
      event.preventDefault();
      const minute = Math.max(
        0,
        Math.min(DAY_MINUTES - SNAP_MINUTES, this.minuteAt(event.clientY))
      );
      const start = Math.floor(minute / 30) * 30;
      this.beginDrag({
        mode: this.placingTodo ? 'place' : 'create',
        moved: false,
        startX: event.clientX,
        startY: event.clientY,
        date,
        anchorMinute: snap(minute),
        startMinute: start,
        endMinute: Math.min(DAY_MINUTES, start + 60),
        occurrence: null,
      });
    },
    startMove(item: BlockOccurrence, event: PointerEvent) {
      if (event.button !== 0) return;
      this.suppressClick = false;
      this.beginDrag({
        mode: 'move',
        moved: false,
        startX: event.clientX,
        startY: event.clientY,
        date: item.date,
        anchorMinute: this.minuteAt(event.clientY) - item.startMinute,
        startMinute: item.startMinute,
        endMinute: item.endMinute,
        occurrence: item,
      });
    },
    startResize(item: BlockOccurrence, event: PointerEvent) {
      if (event.button !== 0) return;
      event.preventDefault();
      this.suppressClick = true;
      this.beginDrag({
        mode: 'resize',
        moved: false,
        startX: event.clientX,
        startY: event.clientY,
        date: item.date,
        anchorMinute: item.startMinute,
        startMinute: item.startMinute,
        endMinute: item.endMinute,
        occurrence: item,
      });
    },
    handleDragMove(event: PointerEvent) {
      const drag = this.drag as DragState | null;
      if (!drag) return;
      const distance = Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY);
      if (!drag.moved && distance < DRAG_THRESHOLD) return;
      drag.moved = true;
      if (drag.mode === 'place') return;
      if (drag.mode === 'todo') {
        this.dragTodo(drag, event);
        return;
      }
      const minute = this.minuteAt(event.clientY);

      if (drag.mode === 'create') {
        const current = Math.max(0, Math.min(DAY_MINUTES, snap(minute)));
        const start = Math.min(drag.anchorMinute, current);
        const end = Math.max(drag.anchorMinute, current);
        drag.startMinute = start;
        drag.endMinute = Math.min(DAY_MINUTES, Math.max(end, start + SNAP_MINUTES));
      } else if (drag.mode === 'resize' && drag.occurrence) {
        drag.endMinute = Math.max(
          drag.startMinute + SNAP_MINUTES,
          Math.min(DAY_MINUTES, snap(minute))
        );
      } else if (drag.mode === 'move' && drag.occurrence) {
        const duration = drag.occurrence.endMinute - drag.occurrence.startMinute;
        const start = Math.max(
          0,
          Math.min(DAY_MINUTES - duration, snap(minute - drag.anchorMinute))
        );
        drag.startMinute = start;
        drag.endMinute = start + duration;
        drag.date = this.dateAt(event.clientX, drag.date);
      }
    },
    handleDragEnd() {
      const drag = this.drag as DragState | null;
      this.stopDragListeners();
      this.drag = null;
      if (!drag) return;

      if (drag.mode === 'todo' && drag.todo) {
        // A tap picks the todo; a drag that ends over the calendar places it there.
        if (!drag.moved) this.startPlacing(drag.todo);
        else if (drag.over) this.placeTodo(drag.todo, drag.date, drag.startMinute);
        return;
      }
      if (drag.mode === 'place') {
        if (!drag.moved && this.placingTodo) {
          this.placeTodo(this.placingTodo, drag.date, drag.startMinute);
        }
        return;
      }

      if (drag.mode === 'create') {
        this.openNewBlock({
          date: drag.date,
          start: minutesToTime(drag.startMinute),
          end: minutesToTime(drag.endMinute),
        });
        return;
      }
      // Swallow the click that follows a drag, but never a later one.
      if (drag.moved) this.suppressClick = true;
      window.setTimeout(() => {
        this.suppressClick = false;
      }, 0);
      if (drag.moved && drag.occurrence) void this.commitDrag(drag);
    },
    async commitDrag(drag: DragState) {
      const item = drag.occurrence as BlockOccurrence;
      const block = item.block;
      const start = minutesToTime(drag.startMinute);
      const end = minutesToTime(drag.endMinute);
      const unchanged =
        drag.date === item.date &&
        drag.startMinute === item.startMinute &&
        drag.endMinute === item.endMinute;
      if (unchanged) return;

      if (!isRepeating(block)) {
        this.updateBlock(block.id, { date: drag.date, start, end });
        this.saveBlocks();
        return;
      }

      const scope = await this.$bvModal.msgBoxConfirm(
        `"${block.title}" is part of a series (${describeRepeat(block)}). ` +
          'Change only this event or every event in the series?',
        {
          title: drag.mode === 'resize' ? 'Change repeating block' : 'Move repeating block',
          okTitle: 'All events',
          cancelTitle: 'Only this event',
          centered: true,
        }
      );
      if (scope === null) return;

      if (scope) {
        const dayDelta = moment(drag.date, DATE_FORMAT).diff(
          moment(item.date, DATE_FORMAT),
          'days'
        );
        const shifted =
          dayDelta !== 0 && !['daily', 'weekdays'].includes(block.repeat)
            ? shiftSeries(block, dayDelta)
            : {};
        this.updateBlock(block.id, { start, end, ...shifted });
      } else {
        const now = moment().toISOString();
        this.updateBlock(block.id, { skipDates: [...block.skipDates, item.date] });
        this.blocks = [
          ...this.blocks,
          this.normalizeBlock({
            ...block,
            id: this.newBlockId(),
            date: drag.date,
            start,
            end,
            repeat: 'none',
            repeatDays: [],
            repeatUntil: '',
            skipDates: [],
            createdAt: now,
            updatedAt: now,
          }),
        ];
      }
      this.saveBlocks();
    },

    // Todos to plan
    async loadTodoSources() {
      const [todos, projects, dayPlan] = await Promise.all([
        peekStoredValue('todos'),
        peekStoredValue('todoProjects'),
        peekStoredValue('todoDayPlan'),
      ]);
      this.todos = normalizePlannableTodos(todos.value);
      this.todoProjects = normalizeTodoProjects(projects.value).sort((a, b) =>
        a.name.localeCompare(b.name)
      );
      const plan = dayPlan.value as Partial<DayPlan> | null;
      this.dayPlan =
        plan && typeof plan.date === 'string' && Array.isArray(plan.todoIds)
          ? { date: plan.date, todoIds: plan.todoIds.filter(id => typeof id === 'string') }
          : null;
      this.todosLoaded = true;
    },
    toggleTodoTray() {
      this.todoTrayOpen = !this.todoTrayOpen;
      writePreference(TODO_TRAY_STORAGE_KEY, this.todoTrayOpen ? 'open' : 'closed');
      if (!this.todoTrayOpen) this.cancelPlacing();
    },
    selectTodoCategory(id: string) {
      this.todoCategoryId = id;
      writePreference(TODO_CATEGORY_STORAGE_KEY, id);
    },
    todoColor(todo: PlannableTodo): string {
      return this.projectColor(todo) || INBOX_PROJECT_COLOR;
    },
    // The colour of a todo's project; empty for the Inbox.
    projectColor(todo: PlannableTodo): string {
      const project = (this.todoProjects as TodoProject[]).find(item => item.id === todo.projectId);
      return project ? project.color : '';
    },
    // The colour of a block's project; empty for the Inbox.
    blockProjectColor(block: TimeBlock): string {
      return this.projectsById[this.blockProject(block)]?.color || '';
    },
    dueLabel(todo: PlannableTodo): string {
      const due = moment(todo.dueDate, DATE_FORMAT);
      const day = due.isSame(moment(), 'day') ? 'today' : due.format('ddd, MMM D');
      return todo.dueTime ? `${day} ${todo.dueTime}` : day;
    },
    startTodoDrag(todo: PlannableTodo, event: PointerEvent) {
      if (event.button !== 0) return;
      // A mouse would otherwise start selecting text.
      if (event.pointerType === 'mouse') event.preventDefault();
      this.beginDrag({
        mode: 'todo',
        moved: false,
        startX: event.clientX,
        startY: event.clientY,
        date: this.focusDate,
        anchorMinute: 0,
        startMinute: 0,
        endMinute: TODO_BLOCK_MINUTES,
        occurrence: null,
        todo,
        clientX: event.clientX,
        clientY: event.clientY,
        over: false,
      });
    },
    // The pointer is over the calendar: the block would start at the quarter hour under it.
    dragTodo(drag: DragState, event: PointerEvent) {
      drag.clientX = event.clientX;
      drag.clientY = event.clientY;
      const scroller = this.$refs.scroll as HTMLElement | undefined;
      const rect = scroller?.getBoundingClientRect();
      drag.over = Boolean(
        rect &&
          event.clientX >= rect.left &&
          event.clientX <= rect.right &&
          event.clientY >= rect.top &&
          event.clientY <= rect.bottom
      );
      if (!drag.over || !scroller || !rect) return;
      const nearTop = event.clientY < rect.top + AUTOSCROLL_EDGE * 2;
      const nearBottom = event.clientY > rect.bottom - AUTOSCROLL_EDGE;
      if (!nearTop && !nearBottom) drag.scrollArmed = true;
      if (drag.scrollArmed && nearTop) scroller.scrollTop -= 12;
      else if (drag.scrollArmed && nearBottom) scroller.scrollTop += 12;
      const start = Math.floor(this.minuteAt(event.clientY) / SNAP_MINUTES) * SNAP_MINUTES;
      drag.startMinute = Math.max(0, Math.min(DAY_MINUTES - TODO_BLOCK_MINUTES, start));
      drag.endMinute = drag.startMinute + TODO_BLOCK_MINUTES;
      drag.date = this.dateAt(event.clientX, drag.date);
    },
    startPlacing(todo: PlannableTodo) {
      this.placingTodo = this.placingTodo && this.placingTodo.id === todo.id ? null : todo;
    },
    cancelPlacing() {
      this.placingTodo = null;
    },
    // A one-hour block for the todo, with its title; it shows the todo's project.
    placeTodo(todo: PlannableTodo, date: string, startMinute: number) {
      const start = Math.max(0, Math.min(DAY_MINUTES - TODO_BLOCK_MINUTES, startMinute));
      const now = moment().toISOString();
      const block = this.normalizeBlock({
        id: this.newBlockId(),
        title: todo.title,
        date,
        start: minutesToTime(start),
        end: minutesToTime(start + TODO_BLOCK_MINUTES),
        notes: '',
        repeat: 'none',
        repeatDays: [],
        repeatUntil: '',
        skipDates: [],
        todoId: todo.id,
        createdAt: now,
        updatedAt: now,
      });
      this.blocks = [...this.blocks, block];
      this.saveBlocks();
      this.placingTodo = null;
      this.placedBlockId = block.id;
      window.setTimeout(() => {
        if (this.placedBlockId === block.id) this.placedBlockId = '';
      }, 1600);
    },
    // The first free hour from now (or from the week on screen, if it is later). Work is
    // not put on weekends or Feiertage. The calendar moves there if it is off screen.
    async placeInNextFreeSlot() {
      const todo = this.placingTodo as PlannableTodo | null;
      if (!todo) return;
      const forWork = isWorkArea(todo.area);
      const slot = firstFreeSlot({
        from: this.rangeDates[0],
        todayKey: today(),
        nowMinute: this.nowMinute,
        busyOn: date => [
          ...occurrencesForDates(this.blocks, [date]),
          ...timedCalendarOccurrences(
            (this.shownCalendarEntries as CalendarEntry[]).filter(entry => entry.busy),
            [date]
          ),
        ],
        skipDay: date => forWork && (isoWeekday(date) >= 6 || Boolean(weekdayFeiertag(date))),
      });
      if (!slot) {
        await this.$bvModal.msgBoxOk('There is no free hour in the next two weeks.', {
          centered: true,
        });
        return;
      }
      if (!this.rangeDates.includes(slot.date)) this.focusOn(slot.date);
      this.placeTodo(todo, slot.date, slot.startMinute);
      this.$nextTick(() => {
        const scroller = this.$refs.scroll as HTMLElement | undefined;
        if (scroller) scroller.scrollTop = Math.max(0, (slot.startMinute / 60) * HOUR_HEIGHT - 80);
      });
    },

    // Presentation helpers
    minuteTop(minute: number): string {
      return `${(minute / 60) * HOUR_HEIGHT}px`;
    },
    rangeStyle(startMinute: number, endMinute: number) {
      return {
        top: this.minuteTop(startMinute),
        height: `${Math.max(18, ((endMinute - startMinute) / 60) * HOUR_HEIGHT - 2)}px`,
      };
    },
    isDragging(item: PositionedOccurrence): boolean {
      return Boolean(this.drag?.moved && this.drag.occurrence?.key === item.key);
    },
    eventStyle(item: PositionedOccurrence) {
      const resizing = this.isDragging(item) && this.drag.mode === 'resize';
      const endMinute = resizing ? this.drag.endMinute : item.endMinute;
      const width = 100 / item.columns;
      return {
        ...this.rangeStyle(item.startMinute, endMinute),
        left: `calc(${item.column * width}% + 2px)`,
        width: `calc(${width}% - 4px)`,
        ...blockColors(this.blockProjectColor(item.block)),
      };
    },
    eventClass(item: PositionedOccurrence) {
      const duration =
        (this.isDragging(item) && this.drag.mode === 'resize'
          ? this.drag.endMinute
          : item.endMinute) - item.startMinute;
      return {
        'cal-event--compact': duration < 45,
        'cal-event--tall': duration >= 90,
        'cal-event--moving': this.isDragging(item) && this.drag.mode === 'move',
        'cal-event--resizing': this.isDragging(item) && this.drag.mode === 'resize',
        'cal-event--past': this.isPast(item),
        'cal-event--todo-done': Boolean(
          item.block.todoId && this.todosById[item.block.todoId]?.completed
        ),
        'cal-event--placed': item.block.id === this.placedBlockId,
      };
    },
    isPast(item: BlockOccurrence): boolean {
      const todayDate = today();
      if (item.date !== todayDate) return item.date < todayDate;
      return item.endMinute <= this.nowMinute;
    },
    eventTimeLabel(item: PositionedOccurrence): string {
      const end =
        this.isDragging(item) && this.drag.mode === 'resize' ? this.drag.endMinute : item.endMinute;
      return `${minutesToTime(item.startMinute)}–${minutesToTime(end)}`;
    },
    eventAriaLabel(item: BlockOccurrence): string {
      const repeat = describeRepeat(item.block);
      return [
        item.block.title,
        this.projectsById[this.blockProject(item.block)]?.name || 'Inbox',
        `${moment(item.date, DATE_FORMAT).format('dddd')} ${item.block.start} to ${item.block.end}`,
        repeat,
      ]
        .filter(Boolean)
        .join(', ');
    },
    durationLabel(minutes: number): string {
      const safeMinutes = Math.max(0, Math.round(minutes));
      const hours = Math.floor(safeMinutes / 60);
      const mins = safeMinutes % 60;
      if (hours && mins) return `${hours}h ${mins}m`;
      if (hours) return `${hours}h`;
      return `${mins}m`;
    },
  },
};
</script>

<style lang="scss" scoped>
.cal-page {
  padding: 0.9rem 1.4rem 1rem;
  color: #0f172a;
}

.cal-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.6rem 0.9rem;
  margin-bottom: 0.7rem;
}

.cal-title {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.1rem 0.75rem;
}

.cal-title h3 {
  font-size: 1.45rem;
}

.cal-subtitle {
  color: #52627a;
  font-size: 0.88rem;
}

.cal-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}

.cal-layout {
  display: grid;
  grid-template-columns: 15.5rem minmax(0, 1fr);
  gap: 1rem;
  align-items: start;
}

.cal-layout--wide {
  grid-template-columns: minmax(0, 1fr);
}

.cal-sidebar {
  display: grid;
  gap: 0.8rem;
}

.cal-panel {
  padding: 0.8rem;
  border: 1px solid rgba(148, 163, 184, 0.35);
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.94);
  box-shadow: 0 12px 28px rgba(15, 23, 42, 0.06);
}

.cal-panel-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 0.5rem;
  color: #52627a;
  font-size: 0.72rem;
  font-weight: 800;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.cal-text-button,
.cal-icon-button {
  padding: 0.1rem 0.35rem;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: #047857;
  font-size: 0.75rem;
  font-weight: 800;
  letter-spacing: normal;
  text-transform: none;
  cursor: pointer;
}

.cal-text-button:hover,
.cal-icon-button:hover {
  background: rgba(16, 185, 129, 0.12);
}

/* Mini month */
.cal-month-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 0.4rem;
  font-size: 0.9rem;
}

.cal-icon-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.8rem;
  height: 1.8rem;
  color: #334155;
}

.cal-month-grid {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 2px;
}

.cal-month-weekday {
  padding: 0.15rem 0;
  color: #64748b;
  font-size: 0.68rem;
  font-weight: 800;
  text-align: center;
}

.cal-month-day {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 1.95rem;
  padding: 0;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: #1e293b;
  font-size: 0.8rem;
  font-weight: 700;
  cursor: pointer;
}

.cal-month-day:hover {
  background: rgba(16, 185, 129, 0.1);
}

.cal-month-day--outside {
  color: #7c8ba1;
}

.cal-month-day--in-range {
  background: rgba(16, 185, 129, 0.13);
  color: #065f46;
}

.cal-month-day--today span:first-child {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.45rem;
  height: 1.45rem;
  border-radius: 999px;
  background: #ec4899;
  color: #ffffff;
}

.cal-month-dot {
  position: absolute;
  bottom: 0.12rem;
  width: 0.26rem;
  height: 0.26rem;
  border-radius: 999px;
  background: #10b981;
}

/* Stats */
.cal-stats {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.4rem;
}

.cal-stat {
  padding: 0.45rem 0.5rem;
  border-top: 3px solid #94a3b8;
  border-radius: 7px;
  background: #f8fafc;
}

.cal-stat span {
  display: block;
  color: #52627a;
  font-size: 0.68rem;
  font-weight: 800;
  text-transform: uppercase;
}

.cal-stat strong {
  font-size: 1rem;
}

.cal-stat--blocks {
  border-top-color: #10b981;
  background: rgba(236, 253, 245, 0.9);
}

.cal-stat--total {
  border-top-color: #2563eb;
  background: rgba(239, 246, 255, 0.9);
}

/* Categories and templates */
.cal-category-list,
.cal-template-list {
  display: grid;
  gap: 0.25rem;
}

.cal-category,
.cal-template {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.5rem;
  width: 100%;
  padding: 0.38rem 0.45rem;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: #1e293b;
  font-size: 0.85rem;
  font-weight: 700;
  text-align: left;
  cursor: pointer;
}

.cal-category:hover,
.cal-template:hover {
  background: rgba(148, 163, 184, 0.14);
}

.cal-category-swatch {
  width: 0.8rem;
  height: 0.8rem;
  border: 2px solid var(--block-color);
  border-radius: 4px;
  background: var(--block-color);
}

.cal-category--hidden {
  color: #94a3b8;
}

.cal-category--hidden .cal-category-swatch {
  background: transparent;
}

.cal-category-hours,
.cal-template small {
  color: #64748b;
  font-size: 0.74rem;
  font-weight: 700;
}

.cal-category-name,
.cal-template-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* Board */
.cal-board {
  min-width: 0;
  padding: 0;
  overflow: hidden;
}

.cal-scroll {
  height: min(74vh, 62rem);
  overflow: auto;
  overscroll-behavior: contain;
  /* Scrolling sideways stops with a whole day at the left edge, next to the hour rail. */
  scroll-snap-type: x mandatory;
  scroll-padding-left: 3.4rem;
}

.cal-head-row,
.cal-body-row {
  display: grid;
  min-width: min-content;
}

.cal-head-row {
  position: sticky;
  top: 0;
  z-index: 6;
  border-bottom: 1px solid rgba(148, 163, 184, 0.35);
  background: rgba(255, 255, 255, 0.97);
  backdrop-filter: blur(6px);
}

.cal-corner {
  position: sticky;
  left: 0;
  z-index: 1;
  background: inherit;
}

.cal-day-head {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.1rem;
  padding: 0.45rem 0.25rem 0.4rem;
  border-left: 1px solid rgba(148, 163, 184, 0.22);
}

.cal-day-head-button {
  display: inline-flex;
  align-items: baseline;
  gap: 0.35rem;
  padding: 0.12rem 0.5rem;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: #334155;
  cursor: pointer;
}

.cal-day-head-button:hover {
  background: rgba(16, 185, 129, 0.12);
}

.cal-day-weekday {
  font-size: 0.74rem;
  font-weight: 800;
  text-transform: uppercase;
}

.cal-day-number {
  font-size: 1.15rem;
  font-weight: 800;
}

.cal-day-head--today .cal-day-head-button {
  background: #ec4899;
  color: #ffffff;
}

.cal-day-load {
  color: #64748b;
  font-size: 0.7rem;
  font-weight: 700;
}

.cal-day-allday {
  display: flex;
  flex-direction: column;
  align-self: stretch;
  gap: 2px;
  min-width: 0;
  margin-top: 0.15rem;
}

.cal-allday-chip {
  display: block;
  max-width: 100%;
  overflow: hidden;
  padding: 0.05rem 0.35rem;
  border-left: 3px solid var(--block-color);
  border-radius: 4px;
  background: var(--block-soft);
  color: #0f172a;
  font-size: 0.68rem;
  font-weight: 700;
  line-height: 1.35;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cal-allday-more {
  padding-left: 0.35rem;
  color: #475569;
  font-size: 0.66rem;
  font-weight: 700;
}

/* A calendar's name, and under it its account (iCloud, Exchange, ...). */
.cal-calendar-name {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.cal-calendar-source {
  overflow: hidden;
  color: #64748b;
  font-size: 0.7rem;
  font-weight: 600;
  line-height: 1.25;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cal-calendar-note {
  margin: 0;
  color: #475569;
  font-size: 0.78rem;
  line-height: 1.4;
}

.cal-rail {
  position: sticky;
  left: 0;
  z-index: 4;
  border-right: 1px solid rgba(148, 163, 184, 0.3);
  background: #ffffff;
}

.cal-rail-label {
  position: absolute;
  right: 0.45rem;
  color: #64748b;
  font-size: 0.7rem;
  font-weight: 800;
  transform: translateY(-50%);
}

.cal-column {
  position: relative;
  border-left: 1px solid rgba(148, 163, 184, 0.22);
  background-image: repeating-linear-gradient(
      to bottom,
      rgba(148, 163, 184, 0.3) 0,
      rgba(148, 163, 184, 0.3) 1px,
      transparent 1px,
      transparent 52px
    ),
    repeating-linear-gradient(
      to bottom,
      transparent 0,
      transparent 26px,
      rgba(226, 232, 240, 0.6) 26px,
      rgba(226, 232, 240, 0.6) 27px,
      transparent 27px,
      transparent 52px
    );
  cursor: cell;
  touch-action: pan-x pan-y;
  user-select: none;
}

.cal-body-row .cal-column {
  scroll-snap-align: start;
}

.cal-day--behind {
  visibility: hidden;
}

.cal-column--weekend {
  background-color: rgba(248, 250, 252, 0.8);
}

.cal-column--today {
  background-color: rgba(236, 253, 245, 0.45);
}

.cal-selection {
  position: absolute;
  right: 2px;
  left: 2px;
  z-index: 5;
  padding: 0.2rem 0.4rem;
  border: 2px dashed #10b981;
  border-radius: 8px;
  background: rgba(16, 185, 129, 0.14);
  color: #065f46;
  font-size: 0.74rem;
  font-weight: 800;
  pointer-events: none;
}

.cal-event {
  position: absolute;
  z-index: 3;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.05rem;
  padding: 0.28rem 0.45rem 0.3rem 0.5rem;
  overflow: hidden;
  border: 1px solid rgba(15, 23, 42, 0.06);
  border-left: 4px solid var(--block-color);
  border-radius: 7px;
  background: linear-gradient(135deg, var(--block-soft), rgba(255, 255, 255, 0.95));
  color: #0f172a;
  box-shadow: 0 4px 12px rgba(15, 23, 42, 0.08);
  cursor: grab;
  text-align: left;
  touch-action: none;
  transition: box-shadow 120ms ease, opacity 120ms ease;
}

.cal-event:hover,
.cal-event:focus-visible {
  z-index: 4;
  border-color: var(--block-color);
  box-shadow: 0 8px 20px rgba(15, 23, 42, 0.14);
  outline: none;
}

.cal-event-title {
  flex: 0 0 auto;
  width: 100%;
  overflow: hidden;
  font-size: 0.82rem;
  font-weight: 800;
  line-height: 1.15;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cal-event--tall .cal-event-title {
  display: -webkit-box;
  overflow-wrap: anywhere;
  white-space: normal;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
}

.cal-event-time {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0 0.25rem;
  color: #475569;
  font-size: 0.7rem;
  font-weight: 700;
}

.cal-event-notes {
  display: none;
  width: 100%;
  overflow: hidden;
  color: #52627a;
  font-size: 0.7rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cal-event--tall .cal-event-notes {
  display: block;
}

.cal-event--compact {
  flex-direction: row;
  align-items: center;
  gap: 0.35rem;
  padding-top: 0;
  padding-bottom: 0;
}

.cal-event--compact .cal-event-title {
  width: auto;
  flex: 0 0 auto;
  max-width: 100%;
}

/* In short blocks the title wins; the time shrinks away first. */
.cal-event--compact .cal-event-time {
  flex: 0 1000 auto;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
}

.cal-event--past {
  opacity: 0.62;
}

.cal-event--moving {
  opacity: 0.35;
}

.cal-event--resizing {
  z-index: 5;
  box-shadow: 0 10px 24px rgba(15, 23, 42, 0.18);
}

.cal-event--ghost {
  z-index: 6;
  right: 2px;
  left: 2px;
  border-style: dashed;
  border-left-style: solid;
  box-shadow: 0 12px 26px rgba(15, 23, 42, 0.2);
  pointer-events: none;
}

.cal-event-repeat {
  color: var(--block-color);
}

.cal-event-resize {
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  height: 7px;
  cursor: ns-resize;
}

.cal-event-resize::after {
  position: absolute;
  bottom: 2px;
  left: 50%;
  width: 1.4rem;
  height: 3px;
  border-radius: 999px;
  background: var(--block-color);
  content: '';
  opacity: 0;
  transform: translateX(-50%);
  transition: opacity 120ms ease;
}

.cal-event:hover .cal-event-resize::after {
  opacity: 0.7;
}

.cal-now {
  position: absolute;
  right: 0;
  left: 0;
  z-index: 5;
  height: 2px;
  background: #ec4899;
  pointer-events: none;
}

.cal-now::before {
  position: absolute;
  top: -4px;
  left: -5px;
  width: 10px;
  height: 10px;
  border-radius: 999px;
  background: #ec4899;
  content: '';
}

.cal-hint {
  margin: 0;
  overflow: hidden;
  padding: 0.35rem 0.8rem;
  border-top: 1px solid rgba(148, 163, 184, 0.25);
  color: #64748b;
  font-size: 0.74rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* Fitted into the window (fitToWindow): the calendar takes the height that is left. */
.cal-layout--fit {
  grid-template-rows: minmax(0, 1fr);
  align-items: stretch;
}

.cal-layout--fit .cal-sidebar {
  min-height: 0;
  overflow-y: auto;
  align-content: start;
}

.cal-layout--fit .cal-main {
  min-height: 0;
}

.cal-layout--fit .cal-board {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-height: 0;
}

.cal-layout--fit .cal-scroll {
  flex: 1 1 auto;
  height: auto;
  min-height: 0;
}

/* Editor */
.cal-weekday-picker {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
}

/* The project field, as on the todo form. */
.cal-project-field {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 0.5rem;
}

.cal-project-composer {
  display: grid;
  grid-template-columns: minmax(10rem, 1fr) auto auto;
  align-items: center;
  gap: 0.7rem;
  margin-top: 0.5rem;
  padding: 0.72rem;
  border: 1px solid rgba(148, 163, 184, 0.32);
  border-radius: 8px;
  background: rgba(248, 250, 252, 0.88);
}

.cal-project-colors {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35rem;
}

.cal-project-color {
  appearance: none;
  width: 1.25rem;
  height: 1.25rem;
  padding: 0;
  border: 2px solid rgba(255, 255, 255, 0.95);
  border-radius: 999px;
  box-shadow: 0 0 0 1px rgba(100, 116, 139, 0.42);
  cursor: pointer;
}

.cal-project-color--active {
  box-shadow: 0 0 0 2px #0f172a;
  transform: scale(1.08);
}

.cal-editor-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.3fr) repeat(2, minmax(0, 1fr));
  gap: 0.6rem;
}

.cal-validation {
  margin: -0.4rem 0 0.7rem;
  color: #be185d;
  font-size: 0.85rem;
  font-weight: 700;
}

.cal-weekday-picker {
  margin: -0.4rem 0 0.8rem;
}

.cal-weekday {
  width: 2.3rem;
  height: 2.3rem;
  border: 1px solid rgba(148, 163, 184, 0.5);
  border-radius: 999px;
  background: #ffffff;
  color: #334155;
  font-size: 0.78rem;
  font-weight: 800;
  cursor: pointer;
}

.cal-weekday--active {
  border-color: #047857;
  background: #047857;
  color: #ffffff;
}

.cal-repeat-end {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
  margin: -0.2rem 0 0.9rem;
}

.cal-repeat-end .form-control {
  width: auto;
}

.cal-editor-note {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  margin-bottom: 0.8rem;
  padding: 0.45rem 0.65rem;
  border-radius: 8px;
  background: rgba(16, 185, 129, 0.1);
  color: #065f46;
  font-size: 0.82rem;
  font-weight: 700;
}

.cal-editor-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}

.cal-editor-spacer {
  flex: 1;
}

/* Todos to plan */
.cal-main {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 0.75rem;
}

.cal-todo-tray {
  display: grid;
  gap: 0.45rem;
  padding: 0.5rem 0.65rem;
}

.cal-todo-cats,
.cal-todo-cards {
  display: flex;
  gap: 0.4rem;
  overflow-x: auto;
  scrollbar-width: none;
  -webkit-overflow-scrolling: touch;
}

.cal-todo-cats::-webkit-scrollbar,
.cal-todo-cards::-webkit-scrollbar {
  display: none;
}

.cal-todo-cat {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 0.4rem;
  padding: 0.25rem 0.65rem;
  border: 1px solid rgba(148, 163, 184, 0.45);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.9);
  color: #1e293b;
  font-size: 0.82rem;
  font-weight: 750;
  white-space: nowrap;
  cursor: pointer;
}

.cal-todo-cat--active {
  border-color: var(--todo-color);
  background: color-mix(in srgb, var(--todo-color) 16%, white);
  box-shadow: 0 0 0 1px var(--todo-color) inset;
}

.cal-todo-cat-dot {
  width: 0.55rem;
  height: 0.55rem;
  border-radius: 999px;
  background: var(--todo-color);
}

.cal-todo-cat-count {
  min-width: 1.3rem;
  padding: 0 0.3rem;
  border-radius: 999px;
  background: rgba(148, 163, 184, 0.2);
  font-size: 0.72rem;
  text-align: center;
}

.cal-todo-cards {
  padding-bottom: 0.15rem;
}

/* A card scrolls the strip sideways; moving it up or down drags it to the calendar. */
.cal-todo-card {
  display: flex;
  flex: 0 0 10.5rem;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.15rem;
  min-height: 3rem;
  padding: 0.38rem 0.5rem;
  border: 1px solid rgba(148, 163, 184, 0.4);
  border-left: 4px solid var(--todo-color);
  border-radius: 8px;
  background: #ffffff;
  color: #0f172a;
  text-align: left;
  cursor: grab;
  touch-action: pan-x;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  transition: box-shadow 120ms ease, transform 120ms ease;
}

.cal-todo-card:hover,
.cal-todo-card:focus-visible {
  box-shadow: 0 6px 16px rgba(15, 23, 42, 0.12);
}

.cal-todo-card--placing {
  box-shadow: 0 0 0 2px var(--todo-color);
  transform: translateY(-1px);
}

.cal-todo-card-title {
  display: -webkit-box;
  overflow: hidden;
  font-size: 0.84rem;
  font-weight: 800;
  line-height: 1.2;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow-wrap: anywhere;
}

.cal-todo-card-meta {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  color: #64748b;
  font-size: 0.72rem;
  font-weight: 700;
}

.cal-todo-card--scheduled .cal-todo-card-meta {
  color: #047857;
}

.cal-todo-empty {
  color: #64748b;
  font-size: 0.85rem;
}

.cal-placing {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0.75rem;
  border: 1px solid rgba(16, 185, 129, 0.5);
  border-radius: 10px;
  background: rgba(236, 253, 245, 0.97);
  color: #064e3b;
  font-size: 0.88rem;
}

.cal-placing-text {
  flex: 1 1 12rem;
  min-width: 0;
}

.cal-placing-text strong {
  margin-left: 0.3rem;
}

.cal-todo-drag-chip {
  position: fixed;
  z-index: 1050;
  max-width: 14rem;
  padding: 0.35rem 0.6rem;
  overflow: hidden;
  border-left: 4px solid var(--todo-color);
  border-radius: 8px;
  background: #ffffff;
  color: #0f172a;
  box-shadow: 0 10px 24px rgba(15, 23, 42, 0.22);
  font-size: 0.84rem;
  font-weight: 800;
  pointer-events: none;
  text-overflow: ellipsis;
  transform: translate(-50%, -120%);
  white-space: nowrap;
}

.cal-event--todo-done .cal-event-title {
  text-decoration: line-through;
}

/* The Mac's calendar entries: only shown, so striped, flat and without the grab hand. */
.cal-event--calendar {
  z-index: 2;
  border-left-width: 3px;
  background: repeating-linear-gradient(
      135deg,
      var(--block-soft) 0 6px,
      rgba(255, 255, 255, 0.55) 6px 12px
    ),
    rgba(255, 255, 255, 0.94);
  box-shadow: none;
  cursor: default;
  touch-action: auto;
}

.cal-event--calendar:hover {
  box-shadow: 0 4px 12px rgba(15, 23, 42, 0.1);
}

/* Marked "free" in the calendar: todos may be planned over it. */
.cal-event--free {
  border-left-style: dashed;
}

.cal-event--todo-done .cal-event-title::before {
  content: '✓ ';
}

.cal-event--placed {
  animation: cal-placed 1.4s ease-out;
}

@keyframes cal-placed {
  0% {
    box-shadow: 0 0 0 4px var(--block-color);
  }

  100% {
    box-shadow: 0 4px 12px rgba(15, 23, 42, 0.08);
  }
}

/* Themes */
/* dark.css gives every button light text. The bright style is light, so the calendar's
   own buttons get dark text back, as the flower style does for all buttons. */
html[data-dashboard-theme='bright'] .cal-page button:not(.btn),
html[data-dashboard-theme='bright'] #cal-block-editor button:not(.btn) {
  color: #1e293b !important;
}

/* ...keeping the colors that mark a state (same selectors, so these win by coming later). */
html[data-dashboard-theme='bright'] .cal-page button.cal-text-button:not(.btn) {
  color: #047857 !important;
}

html[data-dashboard-theme='bright'] .cal-page button.cal-month-day--outside:not(.btn) {
  color: #7c8ba1 !important;
}

html[data-dashboard-theme='bright'] .cal-page button.cal-month-day--in-range:not(.btn) {
  color: #065f46 !important;
}

html[data-dashboard-theme='bright'] .cal-page button.cal-category--hidden:not(.btn) {
  color: #7c8ba1 !important;
}

html[data-dashboard-theme='bright'] .cal-page .cal-day-head--today button:not(.btn),
html[data-dashboard-theme='bright'] #cal-block-editor button.cal-weekday--active:not(.btn),
html[data-dashboard-theme='flower'] #cal-block-editor button.cal-weekday--active:not(.btn) {
  color: #ffffff !important;
}

/* dark.css's light red is for dark backgrounds; on the white editor it needs to be darker. */
html[data-dashboard-theme='bright'] #cal-block-editor .btn-outline-danger:not(:hover) {
  border-color: #c53030 !important;
  color: #c53030 !important;
}

html[data-dashboard-theme='flower'] .cal-page {
  color: #102033;
}

html[data-dashboard-theme='flower'] .cal-panel,
html[data-dashboard-theme='flower'] .cal-rail {
  background: rgba(255, 253, 245, 0.95);
}

html[data-dashboard-theme='flower'] .cal-head-row {
  background: rgba(255, 253, 245, 0.97);
}

html[data-dashboard-theme='flower'] .cal-project-composer {
  background: rgba(255, 253, 245, 0.82);
}

html[data-dashboard-theme='contrast'] .cal-page {
  color: #f8fafc;
}

html[data-dashboard-theme='contrast'] .cal-panel,
html[data-dashboard-theme='contrast'] .cal-rail,
html[data-dashboard-theme='contrast'] .cal-head-row {
  border-color: rgba(148, 163, 184, 0.34);
  background: #111827;
  color: #f8fafc;
}

html[data-dashboard-theme='contrast'] .cal-subtitle,
html[data-dashboard-theme='contrast'] .cal-panel-label,
html[data-dashboard-theme='contrast'] .cal-stat span,
html[data-dashboard-theme='contrast'] .cal-category-hours,
html[data-dashboard-theme='contrast'] .cal-template small,
html[data-dashboard-theme='contrast'] .cal-rail-label,
html[data-dashboard-theme='contrast'] .cal-day-load,
html[data-dashboard-theme='contrast'] .cal-hint,
html[data-dashboard-theme='contrast'] .cal-event-time,
html[data-dashboard-theme='contrast'] .cal-event-notes {
  color: #cbd5e1;
}

html[data-dashboard-theme='contrast'] .cal-month-day,
html[data-dashboard-theme='contrast'] .cal-category,
html[data-dashboard-theme='contrast'] .cal-template,
html[data-dashboard-theme='contrast'] .cal-day-head-button,
html[data-dashboard-theme='contrast'] .cal-icon-button,
html[data-dashboard-theme='contrast'] .cal-event {
  color: #f8fafc;
}

html[data-dashboard-theme='contrast'] .cal-month-day--outside,
html[data-dashboard-theme='contrast'] .cal-category--hidden {
  color: #64748b;
}

html[data-dashboard-theme='contrast'] .cal-stat {
  background: #0f172a;
}

html[data-dashboard-theme='contrast'] .cal-weekday {
  border-color: rgba(148, 163, 184, 0.42);
  background: #0f172a;
}

html[data-dashboard-theme='contrast'] .cal-weekday--active {
  border-color: #34d399;
  background: #047857;
}

html[data-dashboard-theme='contrast'] .cal-project-composer {
  border-color: rgba(148, 163, 184, 0.42);
  background: rgba(15, 23, 42, 0.78);
  color: #e2e8f0;
}

html[data-dashboard-theme='contrast'] .cal-project-color {
  border-color: #0f172a;
}

html[data-dashboard-theme='contrast'] .cal-project-color--active {
  box-shadow: 0 0 0 2px #f8fafc;
}

html[data-dashboard-theme='contrast'] .cal-column {
  background-color: #0b1220;
}

html[data-dashboard-theme='contrast'] .cal-column--weekend {
  background-color: #0f1729;
}

html[data-dashboard-theme='contrast'] .cal-column--today {
  background-color: rgba(16, 185, 129, 0.12);
}

html[data-dashboard-theme='contrast'] .cal-todo-cat,
html[data-dashboard-theme='contrast'] .cal-todo-card,
html[data-dashboard-theme='contrast'] .cal-todo-drag-chip {
  border-color: rgba(148, 163, 184, 0.34);
  background: #0f172a;
  color: #f8fafc;
}

/* Cards keep their project's colour: the stripe, and a tint of it. */
html[data-dashboard-theme='contrast'] .cal-todo-card,
html[data-dashboard-theme='contrast'] .cal-todo-drag-chip {
  border-left-color: var(--todo-color);
  background: color-mix(in srgb, var(--todo-color) 14%, #0f172a);
}

html[data-dashboard-theme='contrast'] .cal-todo-cat--active {
  background: color-mix(in srgb, var(--todo-color) 30%, #0f172a);
}

html[data-dashboard-theme='contrast'] .cal-todo-card-meta,
html[data-dashboard-theme='contrast'] .cal-todo-empty {
  color: #cbd5e1;
}

html[data-dashboard-theme='contrast'] .cal-placing {
  background: #052e22;
  color: #d1fae5;
}

/* Blocks in their colour, clearly, on the dark calendar. */
html[data-dashboard-theme='contrast'] .cal-event {
  border-color: color-mix(in srgb, var(--block-color) 45%, transparent);
  border-left-color: var(--block-color);
  background: linear-gradient(
    135deg,
    color-mix(in srgb, var(--block-color) 42%, #0f172a),
    color-mix(in srgb, var(--block-color) 24%, #0f172a)
  );
}

html[data-dashboard-theme='contrast'] .cal-event--past {
  opacity: 0.78;
}

html[data-dashboard-theme='contrast'] .cal-event--calendar {
  background: repeating-linear-gradient(
    135deg,
    color-mix(in srgb, var(--block-color) 30%, #0f172a) 0 6px,
    color-mix(in srgb, var(--block-color) 18%, #0f172a) 6px 12px
  );
}

html[data-dashboard-theme='contrast'] .cal-allday-chip {
  background: color-mix(in srgb, var(--block-color) 30%, #0f172a);
  color: #f8fafc;
}

html[data-dashboard-theme='contrast'] .cal-allday-more,
html[data-dashboard-theme='contrast'] .cal-calendar-note,
html[data-dashboard-theme='contrast'] .cal-calendar-source {
  color: #cbd5e1;
}

@media (max-width: 960px) {
  .cal-layout {
    grid-template-columns: 1fr;
  }

  .cal-sidebar {
    grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
  }
}

@media (max-width: 640px) {
  .cal-page {
    padding: 0.85rem;
  }

  .cal-editor-grid {
    grid-template-columns: 1fr 1fr;
  }

  .cal-editor-grid > :first-child {
    grid-column: 1 / -1;
  }

  .cal-project-composer {
    grid-template-columns: 1fr;
  }
}

@media (prefers-reduced-motion: reduce) {
  .cal-event,
  .cal-event-resize::after {
    transition: none;
  }
}
</style>
