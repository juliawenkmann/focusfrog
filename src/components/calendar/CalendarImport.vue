<template lang="pug">
//- The Mac's calendars, each with what the Calendar page takes from it.
div.cim
  strong.cim-title Calendars to import
  p.cim-text
    | {{ calendars.length > 0 ? 'What the Calendar page takes from each. It is kept in your account too, so that your phone can show it; the rest stays on this Mac.' : emptyText }}
  //- The account the owner signs in with is the one wanted: say how it gets here.
  p.cim-missing(v-if="missing")
    strong {{ missing }}
    |  is not on this Mac yet. Open System Settings → Internet Accounts → Add Account → Google, sign in, and leave Calendars switched on. It then appears here by itself.
  ul.cim-list(v-if="calendars.length > 0")
    li.cim-row(v-for="calendar in calendars" :key="calendar.id")
      span.cim-dot(:style="{ background: calendar.color }" aria-hidden="true")
      label.cim-name(:for="'cim-' + calendar.id")
        span.cim-name-title {{ calendar.title }}
        small.cim-name-source(v-if="calendar.source") {{ calendar.source }}
      select.custom-select.custom-select-sm.cim-choice(
        :id="'cim-' + calendar.id"
        :value="calendar.choice"
        @change="choose(calendar.id, $event.target.value)"
      )
        option(value="all") Import
        option(v-if="calendar.canHoldBirthdays" value="birthdays") Only birthdays
        option(value="none") {{ calendar.publicHolidays ? 'Only days off' : 'Don’t import' }}
</template>

<script lang="ts">
import { useCloudStore } from '~/stores/cloud';
import { calendarImports, setCalendarImport } from '~/sync/calendarImport';
import { copyCalendarsSoon } from '~/sync/calendarCopy';
import { calendarFeedSource, fetchCalendarFeed } from '~/sync/calendarFeed';
import { isCalendarOf } from '~/util/birthdays';
import type { CalendarFeed } from '~/util/calendarEntries';
import {
  calendarColor,
  CalendarImport as CalendarImportChoice,
  importsFor,
  isBirthdayCalendar,
  isHolidayCalendar,
  isPublicHolidays,
} from '~/util/calendarOverview';

export default {
  name: 'CalendarImport',
  data() {
    return {
      feed: null as CalendarFeed | null,
      loaded: false,
    };
  },
  computed: {
    email(): string {
      return useCloudStore().email;
    },
    imports(): Record<string, CalendarImportChoice> {
      return importsFor(this.feed ? this.feed.calendars : [], calendarImports.choices, this.email);
    },
    // The owner's own address when the Mac has calendars, but none of that account.
    missing(): string {
      const feed = this.feed as CalendarFeed | null;
      if (!feed || feed.status !== 'granted') return '';
      return feed.calendars.some(calendar => isCalendarOf(calendar, this.email)) ? '' : this.email;
    },
    calendars() {
      const feed = this.feed as CalendarFeed | null;
      return (feed ? feed.calendars : []).map(calendar => ({
        ...calendar,
        color: calendarColor(calendar),
        choice: this.imports[calendar.id],
        // Its days off are on the page in any case (the Days off switch).
        publicHolidays: isPublicHolidays(calendar),
        // The others are nothing but birthdays, or have none.
        canHoldBirthdays: !isBirthdayCalendar(calendar) && !isHolidayCalendar(calendar),
      }));
    },
    emptyText(): string {
      if (!calendarFeedSource()) {
        return 'Your calendars are read on your Mac: open FocusFrog there to choose them. What you import is shown here too.';
      }
      if (!this.loaded) return 'Looking for your calendars…';
      if (!this.feed) return 'FocusFrog on this Mac cannot be reached. Open the FocusFrog app.';
      return this.feed.status === 'denied'
        ? 'FocusFrog may not read your calendars. Allow “FocusFrog Calendar” in System Settings → Privacy & Security → Calendars.'
        : 'No calendars found on this Mac yet.';
    },
  },
  async mounted() {
    // Only the calendars are needed here, not their entries: one day of them.
    this.feed = await fetchCalendarFeed('2000-01-01', '2000-01-01');
    this.loaded = true;
  },
  methods: {
    choose(id: string, choice: string) {
      setCalendarImport(id, choice as CalendarImportChoice);
      copyCalendarsSoon();
    },
  },
};
</script>

<style lang="scss" scoped>
.cim {
  display: grid;
  gap: 0.35rem;
}

.cim-title {
  font-size: 0.9rem;
}

.cim-text {
  margin: 0;
  font-size: 0.8rem;
  line-height: 1.35;
  opacity: 0.75;
}

.cim-missing {
  margin: 0.2rem 0;
  padding: 0.45rem 0.6rem;
  border-left: 3px solid #f59e0b;
  border-radius: 6px;
  background: rgba(245, 158, 11, 0.12);
  font-size: 0.8rem;
  line-height: 1.4;
}

.cim-list {
  display: grid;
  gap: 0.35rem;
  max-width: 32rem;
  margin: 0.2rem 0 0;
  padding: 0;
  list-style: none;
}

.cim-row {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) 8.6rem;
  align-items: center;
  gap: 0.55rem;
}

.cim-dot {
  width: 0.7rem;
  height: 0.7rem;
  border-radius: 999px;
}

.cim-name {
  display: flex;
  flex-direction: column;
  min-width: 0;
  margin: 0;
  line-height: 1.2;
}

.cim-name-title,
.cim-name-source {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cim-name-title {
  font-size: 0.86rem;
  font-weight: 700;
}

.cim-name-source {
  opacity: 0.7;
}
</style>
