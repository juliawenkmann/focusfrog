<template lang="pug">
//- Adds or changes one of the owner's own entries: a word, a colour, a photo.
b-modal(
  id="ov-event-form"
  :visible="value"
  :title="event ? 'Edit entry' : 'Add to the calendar'"
  centered
  hide-footer
  @shown="focusTitle"
  @change="$emit('input', $event)"
)
  b-form.ove(@submit.prevent="submit")
    b-form-group(v-if="!many" label="What" label-for="ove-title")
      b-form-input#ove-title(
        ref="title"
        v-model="draft.title"
        placeholder="Rome, concert, Anna visits…"
        autocomplete="off"
        maxlength="120"
      )
    //- What it is gives it its colour. Labels of hidden radio buttons, so the arrow keys
    //- choose too.
    b-form-group
      template(#label)
        | Kind
        span.ove-color-name {{ colorName }}
      div.ove-kinds(role="radiogroup" aria-label="Kind and colour")
        label.ove-kind(
          v-for="color in meanings"
          :key="color.value"
          :class="{ 'ove-kind--active': draft.color === color.value }"
          :style="{ '--swatch': color.value, '--swatch-ink': color.ink }"
        )
          input.ove-hidden-input(v-model="draft.color" type="radio" name="ove-color" :value="color.value")
          span.ove-kind-dot(aria-hidden="true")
          span.ove-kind-label {{ color.meaning }}
        span.ove-colors(v-if="plainColors.length > 0")
          label.ove-color(
            v-for="color in plainColors"
            :key="color.value"
            :class="{ 'ove-color--active': draft.color === color.value }"
            :style="{ '--swatch': color.value, '--swatch-ink': color.ink }"
            :title="'Only a colour: ' + color.name"
          )
            input.ove-hidden-input(
              v-model="draft.color"
              type="radio"
              name="ove-color"
              :value="color.value"
              :aria-label="'Only a colour: ' + color.name"
            )
            icon.ove-color-check(v-if="draft.color === color.value" name="check" scale="0.7")
    //- Birthdays come in numbers: a list of them, one a line.
    template(v-if="isBirthday")
      p.ove-note.ove-birthday Comes back every year, with a todo to congratulate.
        button.ove-link(v-if="!event" type="button" @click="many = !many")
          | {{ many ? 'Add only one' : 'Add several from a list' }}
      b-form-group(v-if="many" label="One birthday a line: the day, then the name" label-for="ove-list")
        b-form-textarea#ove-list(v-model="list" rows="7" max-rows="14" :placeholder="listExample")
        p.ove-note(v-if="list.trim()") {{ listSummary }}
        p.ove-problem(v-if="listed.unread.length > 0") Not read as a birthday: {{ listed.unread.join(' · ') }}

    div.ove-dates(v-if="!many")
      b-form-group(:label="isBirthday ? 'Day' : 'From'" label-for="ove-from")
        b-form-input#ove-from(v-model="draft.from" type="date" @change="keepOrder")
      b-form-group(v-if="!isBirthday" label="To" label-for="ove-to")
        b-form-input#ove-to(v-model="draft.to" type="date" :min="draft.from")
    p.ove-length(v-if="!many && datesValid && !isBirthday") {{ lengthLabel }}
    p.ove-problem(v-else-if="!many && !datesValid && draft.from && draft.to") The last day has to be on or after the first.

    b-form-group(v-if="!many" label="Photo (optional)")
      div.ove-photo(v-if="shownPhoto")
        img.ove-photo-image(:src="shownPhoto" alt="")
        div.ove-photo-actions
          label.ove-photo-button(:class="{ 'ove-photo-button--off': !canPhoto }")
            input.ove-hidden-input(type="file" accept="image/*" :disabled="!canPhoto" @change="pickPhoto")
            icon(name="image" scale="0.8")
            span Change
          button.ove-photo-button(type="button" @click="dropPhoto")
            icon(name="trash-alt" scale="0.8")
            span Remove
      label.ove-photo-add(v-else :class="{ 'ove-photo-add--off': !canPhoto }")
        input.ove-hidden-input(type="file" accept="image/*" :disabled="!canPhoto" @change="pickPhoto")
        icon(name="image" scale="1.3")
        span.ove-photo-add-text {{ photoText }}
      p.ove-problem(v-if="photoProblem" role="alert") {{ photoProblem }}
      p.ove-note(v-if="!canPhoto") Photos are kept in your account. Sign in (the profile, top right) to add one.
      p.ove-note(v-else) Kept in your account only: not on the public site, not on GitHub.

    b-form-group(v-if="!many" label="Notes (optional)" label-for="ove-notes")
      b-form-textarea#ove-notes(v-model="draft.notes" rows="2" max-rows="5" maxlength="2000")

    p.ove-problem(v-if="error") {{ error }}
    div.ove-actions
      template(v-if="event")
        b-button(v-if="!sure" variant="outline-danger" type="button" :disabled="saving" @click="sure = true")
          | Delete
        b-button(v-else variant="danger" type="button" :disabled="saving" @click="$emit('remove', event.id)")
          | Really delete
      span.ove-spacer
      b-button(variant="outline-secondary" type="button" :disabled="saving" @click="$emit('input', false)")
        | Cancel
      b-button(variant="primary" type="submit" :disabled="!canSave")
        | {{ saving ? 'Saving…' : many ? 'Add ' + fresh.length : 'Save' }}
</template>

<script lang="ts">
import 'vue-awesome/icons/check';
import 'vue-awesome/icons/image';
import 'vue-awesome/icons/trash-alt';
import moment from 'moment';
import type { PropType } from 'vue';
import { prepareCalendarPhoto } from '~/sync/calendarPhotos';
import { ListedBirthday, newBirthdays, readBirthdayList } from '~/util/birthdays';
import { BIRTHDAY_COLOR } from '~/util/calendarOverview';
import { base64ToBlob } from '~/util/imageResize';
import { holidayDaysLabel, holidayEventDays } from '~/util/holidayCount';
import {
  DEFAULT_EVENT_COLOR,
  EVENT_COLORS,
  LifeEvent,
  lifeEventColor,
  lifeEventInk,
  lifeEventMeaning,
  lifeEventDays,
} from '~/util/lifeEvents';

const DATE = 'YYYY-MM-DD';

const isDate = (value: string) => moment(value, DATE, true).isValid();

export default {
  name: 'CalendarEventForm',
  props: {
    // Open or closed (v-model).
    value: { type: Boolean, required: true },
    // The entry to change; null for a new one.
    event: { type: Object as PropType<LifeEvent | null>, default: null },
    // A new entry starts on this day.
    date: { type: String, required: true },
    // Its last day, when several were marked.
    until: { type: String, default: '' },
    // The entry's photo as it is now ('' for none, or not arrived yet).
    photoUrl: { type: String, default: '' },
    // Photos need the owner's account.
    canPhoto: { type: Boolean, default: false },
    saving: { type: Boolean, default: false },
    // The own entries there are, to tell which birthdays of a list are new.
    events: { type: Array as PropType<LifeEvent[]>, default: () => [] },
    error: { type: String, default: '' },
  },
  data() {
    return {
      // color: one of EVENT_COLORS (or another an entry came with).
      draft: { title: '', color: DEFAULT_EVENT_COLOR, from: '', to: '', notes: '' },
      // A photo picked here, shown from this device until it is saved.
      file: null as File | null,
      preview: '',
      reading: false,
      photoProblem: '',
      // The entry's photo is to go.
      dropped: false,
      // Several birthdays at once, from a list.
      many: false,
      list: '',
      listExample: '3 Jan Ada\n06.01. Grace',
      // Asked once more before deleting.
      sure: false,
    };
  },
  computed: {
    meanings() {
      return EVENT_COLORS.filter(color => color.meaning);
    },
    // Every colour on offer says what the entry is. One that has another keeps it.
    plainColors(): { name: string; value: string; ink: string }[] {
      const event = this.event as LifeEvent | null;
      const own = event && !lifeEventMeaning(event) ? lifeEventColor(event) : '';
      return own ? [{ name: 'as it is', value: own, ink: lifeEventInk(own) }] : [];
    },
    colorName(): string {
      const plain = this.plainColors.find(each => each.value === this.draft.color);
      return plain ? `Only a colour: ${plain.name}` : '';
    },
    isBirthday(): boolean {
      return this.draft.color === BIRTHDAY_COLOR;
    },
    listed() {
      return readBirthdayList(this.list);
    },
    fresh(): ListedBirthday[] {
      return newBirthdays(this.listed.birthdays, this.events);
    },
    listSummary(): string {
      const there = this.listed.birthdays.length - this.fresh.length;
      return `${this.fresh.length} to add${there > 0 ? `, ${there} there already` : ''}`;
    },
    datesValid(): boolean {
      if (this.isBirthday) return isDate(this.draft.from);
      return isDate(this.draft.from) && isDate(this.draft.to) && this.draft.to >= this.draft.from;
    },
    canSave(): boolean {
      if (this.many) return !this.saving && this.fresh.length > 0;
      return !this.saving && this.draft.title.trim().length > 0 && this.datesValid;
    },
    lengthLabel(): string {
      const days = lifeEventDays(this.draft);
      const first = moment(this.draft.from, DATE);
      const last = moment(this.draft.to, DATE);
      const when =
        days === 1
          ? first.format('dddd, MMMM D, YYYY')
          : `${days} days: ${first.format('ddd, MMM D')} to ${last.format('ddd, MMM D, YYYY')}`;
      // What a holiday costs of the year's days.
      const cost = holidayDaysLabel(holidayEventDays(this.draft).length);
      return cost ? `${when} · ${cost}` : when;
    },
    shownPhoto(): string {
      if (this.preview) return this.preview;
      return this.dropped || this.reading ? '' : this.photoUrl;
    },
    photoText(): string {
      if (this.reading) return 'Reading the photo…';
      return this.photoPending ? 'The photo is on its way…' : 'Add a photo';
    },
    // The entry has a photo that has not arrived from the cloud yet.
    photoPending(): boolean {
      return Boolean(this.event && this.event.photoId && !this.dropped && !this.photoUrl);
    },
  },
  watch: {
    // Another kind has no list.
    isBirthday(is: boolean) {
      if (!is) this.many = false;
    },
    value(shown: boolean) {
      if (shown) this.reset();
      else this.clearPreview();
    },
  },
  beforeDestroy() {
    this.clearPreview();
  },
  methods: {
    reset() {
      const event = this.event as LifeEvent | null;
      this.draft = event
        ? {
            title: event.title,
            color: lifeEventColor(event),
            from: event.from,
            to: event.to,
            notes: event.notes,
          }
        : {
            title: '',
            color: DEFAULT_EVENT_COLOR,
            from: this.date,
            to: this.until || this.date,
            notes: '',
          };
      this.clearPreview();
      this.dropped = false;
      this.sure = false;
      this.many = false;
      this.list = '';
    },
    clearPreview() {
      if (this.preview) URL.revokeObjectURL(this.preview);
      this.preview = '';
      this.file = null;
      this.reading = false;
      this.photoProblem = '';
    },
    focusTitle() {
      if (!this.event) (this.$refs.title as { focus?: () => void } | undefined)?.focus?.();
    },
    // The last day follows a first day that moved past it.
    keepOrder() {
      if (isDate(this.draft.from) && (!isDate(this.draft.to) || this.draft.to < this.draft.from)) {
        this.draft.to = this.draft.from;
      }
    },
    pickPhoto(event: Event) {
      const input = event.target as HTMLInputElement;
      const file = input.files && input.files[0];
      input.value = '';
      if (!file) return;
      this.clearPreview();
      this.file = file;
      this.reading = true;
      // Shown as it will be saved: also when the browser cannot show the file itself (HEIC).
      prepareCalendarPhoto(file).then(
        image => {
          if (this.file !== file) return;
          this.reading = false;
          this.preview = URL.createObjectURL(base64ToBlob(image.data, image.mimeType));
        },
        error => {
          if (this.file !== file) return;
          this.clearPreview();
          this.photoProblem = error.message;
        }
      );
      this.dropped = false;
    },
    dropPhoto() {
      this.clearPreview();
      this.dropped = true;
    },
    submit() {
      if (!this.canSave) return;
      if (this.many) {
        this.$emit('save-birthdays', this.fresh);
        return;
      }
      this.$emit('save', {
        id: this.event ? this.event.id : '',
        title: this.draft.title.trim(),
        color: this.draft.color,
        from: this.draft.from,
        to: this.isBirthday ? this.draft.from : this.draft.to,
        notes: this.draft.notes.trim(),
        file: this.file,
        removePhoto: this.dropped,
      });
    },
  },
};
</script>

<style lang="scss" scoped>
// The dialog is drawn outside the page (bootstrap moves it to the body), so it has none of
// the page's --ov- colours: it uses bootstrap's, which every FocusFrog style themes.
.ove-birthday {
  margin-bottom: 0.8rem;
}

.ove-link {
  margin-left: 0.4rem;
  padding: 0;
  border: 0;
  background: transparent;
  color: #3b82f6 !important;
  font-weight: 700;
  cursor: pointer;
}

.ove-color-name {
  margin-left: 0.5rem;
  font-weight: 600;
  opacity: 0.65;
}

.ove-kinds {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(7.6rem, 1fr));
  gap: 0.4rem;
}

.ove-kind {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  min-width: 0;
  margin: 0;
  padding: 0.4rem 0.5rem;
  border: 1.5px solid rgba(148, 163, 184, 0.45);
  border-radius: 10px;
  font-size: 0.84rem;
  font-weight: 700;
  cursor: pointer;
}

.ove-kind:hover,
.ove-kind:focus-within {
  border-color: var(--swatch);
}

.ove-kind--active {
  border-color: var(--swatch);
  background: var(--swatch);
  color: var(--swatch-ink) !important;
}

.ove-kind-dot {
  flex: 0 0 auto;
  width: 0.85rem;
  height: 0.85rem;
  border-radius: 999px;
  background: var(--swatch);
}

.ove-kind--active .ove-kind-dot {
  background: var(--swatch-ink);
}

.ove-kind-label {
  overflow: hidden;
  color: inherit !important;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ove-colors {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0 0.3rem;
}

// A round swatch; the picked one has a ring and a tick.
.ove-color {
  position: relative;
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  width: 1.6rem;
  height: 1.6rem;
  margin: 0;
  border-radius: 999px;
  background: var(--swatch);
  cursor: pointer;
  transition: transform 0.12s ease;
}

.ove-color:hover,
.ove-color:focus-within {
  transform: scale(1.12);
}

.ove-color--active {
  outline: 2px solid var(--swatch);
  outline-offset: 2px;
}

.ove-color-check {
  color: var(--swatch-ink) !important;
}

.ove-dates {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.6rem;
}

.ove-dates .form-group {
  margin-bottom: 0.35rem;
}

.ove-length,
.ove-note,
.ove-problem {
  margin: 0 0 1rem;
  font-size: 0.8rem;
}

.ove-length,
.ove-note {
  opacity: 0.75;
}

.ove-note {
  margin: 0.35rem 0 0;
}

.ove-problem {
  color: #dc2626 !important;
  font-weight: 700;
}

.ove-photo {
  position: relative;
  overflow: hidden;
  border-radius: 12px;
}

.ove-photo-image {
  display: block;
  width: 100%;
  aspect-ratio: 16 / 9;
  object-fit: cover;
}

.ove-photo-actions {
  position: absolute;
  right: 0.5rem;
  bottom: 0.5rem;
  display: flex;
  gap: 0.35rem;
}

.ove-photo-button {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  margin: 0;
  padding: 0.3rem 0.6rem;
  border: 0;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.72);
  color: #ffffff !important;
  font-size: 0.78rem;
  font-weight: 700;
  cursor: pointer;
}

.ove-photo-button span {
  color: #ffffff !important;
}

.ove-photo-button:hover,
.ove-photo-button:focus-within {
  background: rgba(15, 23, 42, 0.9);
}

.ove-photo-button--off,
.ove-photo-add--off {
  cursor: not-allowed;
  opacity: 0.55;
}

// The radio buttons and the file picker are hidden: their labels are the buttons.
.ove-hidden-input {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  opacity: 0;
  pointer-events: none;
}

.ove-photo-add {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.35rem;
  margin: 0;
  padding: 1.1rem 0.5rem;
  border: 1.5px dashed rgba(148, 163, 184, 0.6);
  border-radius: 12px;
  font-size: 0.86rem;
  font-weight: 700;
  cursor: pointer;
  transition: border-color 0.12s ease, background-color 0.12s ease;
}

.ove-photo-add:not(.ove-photo-add--off):hover,
.ove-photo-add:not(.ove-photo-add--off):focus-within {
  border-color: #0ea5e9;
  background: rgba(14, 165, 233, 0.08);
}

.ove-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  margin-top: 0.5rem;
}

.ove-spacer {
  flex: 1 1 auto;
}
</style>
