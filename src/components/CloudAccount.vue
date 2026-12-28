<template lang="pug">
div.cloud-account(v-if="cloud.available")
  button.cloud-account-toggle(
    ref="toggle"
    type="button"
    :data-state="cloud.status"
    :aria-expanded="open ? 'true' : 'false'"
    aria-controls="cloud-account-panel"
    :aria-label="'Profile: ' + cloud.statusLabel"
    :title="'Profile · ' + cloud.statusLabel"
    @click="open = !open"
  )
    icon(:name="cloud.signedIn ? 'user-lock' : 'user'")
    span.cloud-account-dot(aria-hidden="true")
  div#cloud-account-panel.cloud-account-panel(
    v-if="open"
    role="dialog"
    aria-label="Profile"
    @keydown.esc="close"
  )
    div.cloud-account-head
      strong Profile
      button.cloud-account-close(type="button" aria-label="Close" @click="close")
        icon(name="times")

    //- Who is signed in, and whether this device is in sync with the others.
    section.cloud-account-section(aria-labelledby="cloud-account-sync-title")
      div.cloud-account-section-head
        strong#cloud-account-sync-title Account and sync
        span.cloud-account-status(:data-state="cloud.status") {{ cloud.statusLabel }}
      p.cloud-account-emulator(v-if="cloud.emulators") Test data (local emulator)
      template(v-if="cloud.status === 'signedOut' || cloud.status === 'starting'")
        p.cloud-account-text
          | Sign in to keep your todos, dreams and time blocks in sync with your phone.
          | Only your account can see them.
        cloud-sign-in-form(@signed-in="close")
      template(v-else-if="cloud.status === 'error'")
        p.cloud-account-text FocusFrog could not reach the cloud: {{ cloud.error }}
      template(v-else)
        p.cloud-account-text(v-if="cloud.status === 'notAllowed'")
          | FocusFrog only syncs for its owner. Sign out and use the owner account.
        div.cloud-account-who
          span.cloud-account-email(v-if="cloud.email" :title="cloud.email") {{ cloud.email }}
          button.btn.btn-outline-secondary.btn-sm(type="button" :disabled="signingOut" @click="signOut")
            | {{ signingOut ? 'Signing out…' : 'Sign out' }}

    //- The hosted page takes its settings from the Mac, but for the calendars it imports.
    section.cloud-account-settings(v-if="hosted" aria-labelledby="cloud-account-hosted-title")
      strong#cloud-account-hosted-title Settings
      calendar-import

    background-pictures(v-if="cloud.canUse")

    //- The Mac's own page has a Settings page.
    section.cloud-account-settings(v-if="settingsGroups.length > 0" aria-labelledby="cloud-account-settings-title")
      strong#cloud-account-settings-title Settings
      ul.cloud-account-settings-list
        li(v-for="group in settingsGroups" :key="group.id")
          router-link.cloud-account-setting(:to="'/settings/' + group.id" @click.native="open = false")
            span.cloud-account-setting-icon
              icon(:name="group.icon")
            span.cloud-account-setting-text
              span.cloud-account-setting-name {{ group.label }}
              small.cloud-account-setting-help {{ group.help }}
            icon.cloud-account-setting-arrow(name="chevron-right")
</template>

<script lang="ts">
import 'vue-awesome/icons/calendar-alt';
import 'vue-awesome/icons/chevron-right';
import 'vue-awesome/icons/code';
import 'vue-awesome/icons/cog';
import 'vue-awesome/icons/palette';
import 'vue-awesome/icons/tags';
import 'vue-awesome/icons/times';
import 'vue-awesome/icons/user';
import 'vue-awesome/icons/user-lock';
import 'vue-awesome/icons/user-shield';
import BackgroundPictures from '~/components/BackgroundPictures.vue';
import CloudSignInForm from '~/components/CloudSignInForm.vue';
import CalendarImport from '~/components/calendar/CalendarImport.vue';
import { useCloudStore } from '~/stores/cloud';
import { IS_CLOUD_BUILD } from '~/sync/config';

// The groups of the Settings page (views/settings/Settings.vue), each a line in the profile.
const SETTINGS_GROUPS = [
  { id: 'general', label: 'General', icon: 'cog', help: 'Start of the day, landing page, hints' },
  { id: 'appearance', label: 'Appearance', icon: 'palette', help: 'Theme and chart colours' },
  {
    id: 'calendars',
    label: 'Calendars',
    icon: 'calendar-alt',
    help: 'Which ones the Calendar page imports',
  },
  {
    id: 'categorization',
    label: 'Categorization',
    icon: 'tags',
    help: 'What counts as work, and as what',
  },
  { id: 'privacy', label: 'Privacy', icon: 'user-shield', help: 'What is never stored' },
  { id: 'developer', label: 'Developer', icon: 'code', help: 'Experimental options' },
];

// The profile in the top bar: sign in and see whether this device is in sync (a lock on the
// person once signed in), keep background pictures, and get to the settings.
export default {
  name: 'CloudAccount',
  components: { BackgroundPictures, CalendarImport, CloudSignInForm },
  data() {
    return {
      open: false,
      signingOut: false,
      hosted: IS_CLOUD_BUILD,
      // The hosted page has no Settings page.
      settingsGroups: IS_CLOUD_BUILD ? [] : SETTINGS_GROUPS,
    };
  },
  computed: {
    cloud() {
      return useCloudStore();
    },
  },
  watch: {
    open(isOpen: boolean) {
      if (isOpen) document.addEventListener('pointerdown', this.closeOnOutsideClick);
      else document.removeEventListener('pointerdown', this.closeOnOutsideClick);
    },
  },
  beforeDestroy() {
    document.removeEventListener('pointerdown', this.closeOnOutsideClick);
  },
  methods: {
    close() {
      this.open = false;
      (this.$refs.toggle as HTMLElement | undefined)?.focus();
    },
    closeOnOutsideClick(event: PointerEvent) {
      if (!this.$el.contains(event.target as Node)) this.open = false;
    },
    async signOut() {
      this.signingOut = true;
      try {
        await this.cloud.signOut();
      } finally {
        this.signingOut = false;
      }
    },
  },
};
</script>

<style lang="scss" scoped>
.cloud-account {
  position: relative;
  display: flex;
  align-items: center;
  margin-right: 0.5rem;
}

.cloud-account-toggle {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2.25rem;
  height: 2.25rem;
  border: 1px solid rgba(15, 23, 42, 0.16);
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.85);
  color: #102033;
  cursor: pointer;
}

.cloud-account-toggle .fa-icon {
  width: 1rem;
  height: 1rem;
  fill: currentColor;
}

.cloud-account-dot {
  position: absolute;
  top: 0.1rem;
  right: 0.1rem;
  width: 0.6rem;
  height: 0.6rem;
  border: 2px solid #ffffff;
  border-radius: 50%;
  background: #94a3b8;
}

.cloud-account-toggle[data-state='synced'] .cloud-account-dot {
  background: #10b981;
}

.cloud-account-toggle[data-state='saving'] .cloud-account-dot,
.cloud-account-toggle[data-state='waiting'] .cloud-account-dot,
.cloud-account-toggle[data-state='starting'] .cloud-account-dot {
  background: #f59e0b;
}

.cloud-account-toggle[data-state='error'] .cloud-account-dot,
.cloud-account-toggle[data-state='notAllowed'] .cloud-account-dot {
  background: #ef4444;
}

.cloud-account-panel {
  position: absolute;
  z-index: 1050;
  top: calc(100% + 0.5rem);
  right: 0;
  width: min(22rem, calc(100vw - 2rem));
  // The pictures make it tall: it scrolls rather than running off a short window or phone.
  max-height: calc(100vh - 5rem);
  max-height: calc(100dvh - 5rem);
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 1rem;
  border: 1px solid rgba(15, 23, 42, 0.14);
  border-radius: 16px;
  background: #ffffff;
  color: #102033;
  box-shadow: 0 18px 44px rgba(15, 23, 42, 0.2);
}

// On small screens the profile sits mid-bar, so a panel hanging from it ran off the left edge:
// there it hangs from the bar's right edge instead (the bar is the next positioned box).
@media (max-width: 991.98px) {
  .cloud-account {
    position: static;
  }

  .cloud-account-panel {
    right: 1rem;
    max-height: calc(100vh - 9rem);
    max-height: calc(100dvh - 9rem);
  }
}

.cloud-account-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 0.5rem;
  font-size: 1.05rem;
}

// The panel's first section; the others bring their own line above them.
.cloud-account-section-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.2rem 0.6rem;
  margin-bottom: 0.45rem;
  font-size: 0.95rem;
}

.cloud-account-section-head .cloud-account-status {
  margin: 0;
  font-size: 0.8rem;
}

// Who is signed in, with the way out beside it.
.cloud-account-who {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.6rem;
}

.cloud-account-email {
  overflow: hidden;
  min-width: 0;
  font-size: 0.86rem;
  font-weight: 700;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cloud-account-who .btn {
  flex: 0 0 auto;
}

.cloud-account-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2rem;
  height: 2rem;
  border: 0;
  border-radius: 50%;
  background: transparent;
  cursor: pointer;
}

.cloud-account-close .fa-icon {
  width: 0.7rem;
  fill: currentColor;
}

.cloud-account-text,
.cloud-account-status,
.cloud-account-emulator {
  margin: 0 0 0.7rem;
  font-size: 0.86rem;
  line-height: 1.4;
}

.cloud-account-emulator {
  display: inline-block;
  padding: 0.15rem 0.5rem;
  border-radius: 999px;
  background: #fef3c7;
  color: #92400e;
  font-weight: 700;
}

.cloud-account-status {
  font-weight: 750;
}

.cloud-account-status[data-state='synced'] {
  color: #047857;
}

// The settings: a line for each group of the Settings page.
.cloud-account-settings {
  margin-top: 0.85rem;
  padding-top: 0.8rem;
  border-top: 1px solid rgba(148, 163, 184, 0.35);
  font-size: 0.95rem;
}

.cloud-account-settings-list {
  display: grid;
  gap: 1px;
  margin: 0.4rem 0 0;
  padding: 0;
  list-style: none;
}

.cloud-account-setting {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.65rem;
  padding: 0.4rem 0.45rem;
  border-radius: 10px;
  color: #102033 !important;
  text-decoration: none !important;
}

.cloud-account-setting:hover,
.cloud-account-setting:focus-visible,
.cloud-account-setting.router-link-active {
  background: rgba(16, 185, 129, 0.12);
}

.cloud-account-setting-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.9rem;
  height: 1.9rem;
  border-radius: 9px;
  background: rgba(148, 163, 184, 0.18);
}

.cloud-account-setting .fa-icon {
  width: 0.9rem;
  height: 0.9rem;
  fill: currentColor;
}

.cloud-account-setting-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
  line-height: 1.2;
}

.cloud-account-setting-name {
  color: #102033 !important;
  font-size: 0.88rem;
  font-weight: 700;
}

.cloud-account-setting-help {
  overflow: hidden;
  color: #5b6b82 !important;
  font-size: 0.74rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cloud-account-setting .cloud-account-setting-arrow {
  width: 0.55rem;
  opacity: 0.55;
}

html[data-dashboard-theme='contrast'] .cloud-account-settings {
  border-top-color: var(--ff-dark-border-soft);
}

html[data-dashboard-theme='contrast'] .cloud-account-setting,
html[data-dashboard-theme='contrast'] .cloud-account-setting-name {
  color: var(--ff-dark-text) !important;
}

html[data-dashboard-theme='contrast'] .cloud-account-setting-help {
  color: var(--ff-dark-muted) !important;
}

html[data-dashboard-theme='contrast'] .cloud-account-setting-icon {
  background: rgba(148, 163, 184, 0.16);
}

html[data-dashboard-theme='contrast'] .cloud-account-setting:hover,
html[data-dashboard-theme='contrast'] .cloud-account-setting:focus-visible,
html[data-dashboard-theme='contrast'] .cloud-account-setting.router-link-active {
  background: rgba(52, 211, 153, 0.16);
}

/* dark.css gives every button light text, and in the contrast style all text: the profile
   button and the panel are dark there, and keep their dark text in the bright style. */
html[data-dashboard-theme='bright'] .cloud-account-toggle,
html[data-dashboard-theme='bright'] .cloud-account-close {
  color: #102033 !important;
}

html[data-dashboard-theme='contrast'] .cloud-account-toggle {
  border-color: var(--ff-dark-border);
  background: var(--ff-dark-surface-2);
}

html[data-dashboard-theme='contrast'] .cloud-account-dot {
  border-color: var(--ff-dark-surface-2);
}

html[data-dashboard-theme='contrast'] .cloud-account-panel {
  border-color: var(--ff-dark-border);
  background: var(--ff-dark-surface-2);
  color: var(--ff-dark-text);
  box-shadow: 0 18px 44px rgba(0, 0, 0, 0.5);
}

html[data-dashboard-theme='contrast'] .cloud-account-status[data-state='synced'] {
  color: var(--ff-dark-green) !important;
}

html[data-dashboard-theme='contrast'] .cloud-account-emulator {
  color: #92400e !important;
}
</style>
