<template lang="pug">
div.app-header(:class="{'fixed-top-padding': fixedTopMenu}")
  b-navbar.aw-navbar(:toggleable="isCloudBuild ? 'md' : 'lg'" :fixed="fixedTopMenu ? 'top' : null")
    b-navbar-brand.app-brand(to="/home" aria-label="FocusFrog home")
      span.brand-logo(aria-hidden="true")
        img.brand-logo-img(src="/focusfrog-logo.svg" alt="" draggable="false")
      span.brand-copy
        span.brand-name FocusFrog
        span.brand-tagline eat the frog first

    //- Sync and theme stay in the bar on every screen size (not behind the menu button).
    div.app-header-tools
      cloud-account
      b-button-group.app-theme-toggle(size="sm" aria-label="FocusFrog theme")
        b-button(
          v-for="option in focusFrogThemeOptions"
          :key="option.value"
          :variant="focusFrogTheme === option.value ? 'primary' : 'outline-secondary'"
          :title="option.title"
          :aria-label="option.title"
          @click="setFocusFrogTheme(option.value)"
        )
          span.theme-flower-symbol(
            v-if="option.value === 'flower' || option.value === 'blackflower'"
            :class="{ 'theme-flower-symbol--black': option.value === 'blackflower' }"
            aria-hidden="true"
          )
            span.theme-flower-petal.theme-flower-petal--1
            span.theme-flower-petal.theme-flower-petal--2
            span.theme-flower-petal.theme-flower-petal--3
            span.theme-flower-petal.theme-flower-petal--4
            span.theme-flower-petal.theme-flower-petal--5
            span.theme-flower-petal.theme-flower-petal--6
            span.theme-flower-center
          icon(v-else :name="option.icon")

    b-navbar-toggle(target="nav-collapse")

    b-collapse#nav-collapse(is-nav)
      b-navbar-nav
        b-nav-item(to="/home")
          div.px-2.px-lg-1
            icon(name="clock")
            | Hours

        b-nav-item(to="/time-blocking")
          div.px-2.px-lg-1
            icon(name="calendar-week")
            | Time Blocking

        b-nav-item(to="/calendar")
          div.px-2.px-lg-1
            icon(name="calendar-alt")
            | Calendar

        b-nav-item(to="/pomodoro")
          div.px-2.px-lg-1
            icon(name="clock")
            | Pomodoro
        b-nav-item(to="/todos")
          div.px-2.px-lg-1
            icon(name="tasks")
            | Todos
        b-nav-item(to="/vision-board")
          div.px-2.px-lg-1
            icon(name="images")
            | Vision

      b-navbar-nav.ml-auto(v-if="!isCloudBuild")
        b-nav-item(to="/settings")
          div.px-2.px-lg-1
            icon(name="cog")
            | Settings

  //- On phones the pages sit in a tab bar at the bottom, within thumb reach.
  nav.app-tabbar(v-if="isCloudBuild" aria-label="FocusFrog pages")
    router-link.app-tabbar-item(v-for="tab in tabs" :key="tab.to" :to="tab.to")
      icon(:name="tab.icon")
      span {{ tab.label }}
</template>

<style lang="scss" scoped>
.fixed-top-padding {
  padding-bottom: 3.5em;
}
</style>

<script lang="ts">
// only import the icons you use to reduce bundle size
import 'vue-awesome/icons/clock';
import 'vue-awesome/icons/cog';
import 'vue-awesome/icons/calendar-alt';
import 'vue-awesome/icons/calendar-week';
import 'vue-awesome/icons/tasks';
import 'vue-awesome/icons/images';
import 'vue-awesome/icons/moon';
import 'vue-awesome/icons/sun';

import { mapState } from 'pinia';
import CloudAccount from '~/components/CloudAccount.vue';
import { IS_CLOUD_BUILD } from '~/sync/config';
import { useSettingsStore } from '~/stores/settings';
import { backgroundPictures, showFlowerBackground } from '~/sync/backgroundPictures';
import { nextFlowerBackground } from '~/util/flowerBackgrounds';
import {
  applyFocusFrogTheme,
  normalizeFocusFrogTheme,
  showsFlowerPictures,
} from '~/util/focusFrogTheme';

export default {
  name: 'Header',
  components: { CloudAccount },
  data() {
    return {
      // Make configurable?
      fixedTopMenu: this.$isAndroid,
      isCloudBuild: IS_CLOUD_BUILD,
    };
  },
  computed: {
    // The phone's tab bar: the routes that name a tab (route.js).
    tabs() {
      return this.$router.options.routes
        .filter(route => route.meta?.tab)
        .map(route => ({ to: route.path, ...route.meta.tab }));
    },
    ...mapState(useSettingsStore, [
      'focusFrogTheme',
      'focusFrogFlowerBackground',
      'focusFrogHiddenBackgrounds',
    ]),
    focusFrogThemeOptions() {
      return [
        {
          value: 'bright',
          text: 'Bright',
          icon: 'sun',
          title: 'Use the brighter FocusFrog style',
        },
        {
          value: 'contrast',
          text: 'Contrast',
          icon: 'moon',
          title: 'Use the higher-contrast FocusFrog style',
        },
        {
          value: 'flower',
          text: 'Flower',
          icon: '',
          title:
            this.focusFrogTheme === 'flower'
              ? 'Show another flower background'
              : 'Use the nostalgic flower FocusFrog style',
        },
        {
          value: 'blackflower',
          text: 'Black flower',
          icon: '',
          title:
            this.focusFrogTheme === 'blackflower'
              ? 'Show another black flower background'
              : 'Use the dark black flower FocusFrog style',
        },
      ];
    },
  },
  watch: {
    focusFrogTheme(theme) {
      this.applyFocusFrogTheme(theme);
    },
    focusFrogFlowerBackground(background) {
      showFlowerBackground(background);
    },
  },
  mounted() {
    this.applyFocusFrogTheme(this.focusFrogTheme);
    showFlowerBackground(this.focusFrogFlowerBackground);
  },
  methods: {
    applyFocusFrogTheme(theme) {
      applyFocusFrogTheme(theme);
    },
    async setFocusFrogTheme(theme) {
      const nextTheme = normalizeFocusFrogTheme(theme);
      this.applyFocusFrogTheme(nextTheme);
      // Every click on a flower button (light or black) brings a new background, also one of
      // the owner's own pictures, never one removed (BackgroundPictures in the lock's panel).
      if (showsFlowerPictures(nextTheme)) {
        const background = nextFlowerBackground(
          this.focusFrogFlowerBackground,
          Math.random,
          backgroundPictures.items.map(picture => picture.id),
          this.focusFrogHiddenBackgrounds
        );
        showFlowerBackground(background);
        await useSettingsStore().update({
          focusFrogTheme: nextTheme,
          focusFrogFlowerBackground: background,
        });
        return;
      }
      if (this.focusFrogTheme === nextTheme) return;
      await useSettingsStore().update({ focusFrogTheme: nextTheme });
    },
  },
};
</script>

<style lang="scss" scoped>
@use '../style/globals' as *;

// Above the page and the frog reminder (so the sync panel opens over them), below
// dialogs (Bootstrap's backdrop starts at 1040).
.app-header {
  position: relative;
  z-index: 1035;
}

.aw-navbar {
  background-color: white;
  border: solid $lightBorderColor;
  border-width: 0 0 1px 0;
  min-height: 3.6rem;
}

.app-header-tools {
  display: flex;
  align-items: center;
  gap: 0.1rem;
  order: 3;
  margin-left: 0.5rem;
}

.aw-navbar .navbar-brand:not(.app-brand),
.aw-navbar .abs-center {
  display: none !important;
}

.app-brand {
  display: flex !important;
  align-items: center;
  gap: 0.55rem;
  margin-right: 0.95rem;
  padding: 0.22rem 0.7rem 0.22rem 0.2rem;
  border-radius: 999px;
  color: #102033 !important;
  text-decoration: none;
}

.app-brand:hover,
.app-brand:focus {
  background-color: rgba(5, 150, 105, 0.1);
  color: #102033 !important;
  text-decoration: none;
}

.brand-logo {
  position: relative;
  flex: 0 0 auto;
  width: 2.4rem;
  height: 2.35rem;
  border: 1px solid rgba(15, 23, 42, 0.16);
  border-radius: 50%;
  background: linear-gradient(135deg, #f8fbff 0%, #ffffff 56%, #fff7ed 100%);
  box-shadow: 0 9px 20px rgba(15, 23, 42, 0.14);
  overflow: visible;
}

.brand-logo-img {
  position: absolute;
  inset: 0.2rem 0.16rem 0.24rem 0.2rem;
  width: calc(100% - 0.36rem);
  height: calc(100% - 0.44rem);
  object-fit: contain;
  pointer-events: none;
}

.brand-copy {
  display: flex;
  flex-direction: column;
  line-height: 1.02;
}

.brand-name {
  color: #102033 !important;
  font-size: 1.08rem;
  font-weight: 800;
}

.brand-tagline {
  color: #64748b !important;
  font-size: 0.68rem;
  font-weight: 650;
}

.nav-item {
  align-items: center;

  margin-left: 0.2em;
  margin-right: 0.2em;
  border-radius: 0.5em;

  &:hover {
    background-color: #ddd;
  }
}

// Seven pages in the bar: a little closer together where the window is only just wide
// enough, so each keeps its icon and name on one line.
@media (min-width: 992px) and (max-width: 1199.98px) {
  .nav-item {
    margin-right: 0.05em;
    margin-left: 0.05em;
  }

  .nav-item .px-lg-1 {
    padding-right: 0 !important;
    padding-left: 0 !important;
  }
}

.app-theme-toggle {
  align-items: center;
}

.app-theme-toggle .btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.15rem;
  width: 2.25rem;
  min-height: 2rem;
  padding-right: 0;
  padding-left: 0;
  border-color: rgba(100, 116, 139, 0.55);
  font-weight: 650;
  line-height: 1;
}

.app-theme-toggle .btn-primary {
  border-color: #2563eb;
  background: #2563eb;
}

.theme-flower-symbol {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.1rem;
  height: 1.1rem;
  margin: 0 auto;
}

.theme-flower-petal,
.theme-flower-center {
  position: absolute;
  top: 50%;
  left: 50%;
  display: block;
}

.theme-flower-petal {
  width: 0.38rem;
  height: 0.52rem;
  border: 1px solid rgba(30, 64, 110, 0.28);
  border-radius: 999px 999px 760px 760px;
  background: linear-gradient(180deg, #bfdbfe, #3b82f6);
  transform: translate(-50%, -50%) rotate(var(--theme-flower-angle)) translateY(-0.34rem);
  transform-origin: 50% 50%;
}

.theme-flower-petal--1 {
  --theme-flower-angle: 0deg;
}

.theme-flower-petal--2 {
  --theme-flower-angle: 60deg;
}

.theme-flower-petal--3 {
  --theme-flower-angle: 120deg;
}

.theme-flower-petal--4 {
  --theme-flower-angle: 180deg;
}

.theme-flower-petal--5 {
  --theme-flower-angle: 240deg;
}

.theme-flower-petal--6 {
  --theme-flower-angle: 300deg;
}

.theme-flower-center {
  width: 0.4rem;
  height: 0.4rem;
  border-radius: 50%;
  background: #fffdf4;
  box-shadow: inset 0 0 0 1px rgba(30, 64, 110, 0.28);
  transform: translate(-50%, -50%);
}

// Black flower: dark petals with a light edge, so they show on dark and light buttons.
.theme-flower-symbol--black .theme-flower-petal {
  border-color: rgba(226, 232, 240, 0.7);
  background: linear-gradient(180deg, #334155, #020617);
}

.theme-flower-symbol--black .theme-flower-center {
  background: #f472b6;
  box-shadow: inset 0 0 0 1px rgba(2, 6, 23, 0.4);
}

@media (max-width: 991.98px) {
  .app-brand {
    margin-right: auto;
  }

  .brand-tagline {
    display: none;
  }

  // Next to the menu button, which collapses the page links on small screens.
  html:not(.ff-cloud) .app-header-tools {
    order: 0;
    margin-left: 0;
  }
}

.app-tabbar {
  display: none;
}

// The phone build: tools stay in the bar, the pages move to the tab bar at the bottom.
@media (max-width: 767.98px) {
  html.ff-cloud .app-header-tools {
    order: 0;
    margin-left: 0;
  }

  html.ff-cloud .navbar-toggler,
  html.ff-cloud #nav-collapse {
    display: none !important;
  }

  .app-tabbar {
    position: fixed;
    z-index: 1030;
    right: 0;
    bottom: 0;
    left: 0;
    display: grid;
    grid-auto-columns: 1fr;
    grid-auto-flow: column;
    // Six tabs: close together, so the longest name (Pomodoro) keeps its room.
    gap: 0.1rem;
    padding: 0.4rem 0.3rem calc(0.4rem + env(safe-area-inset-bottom));
    border-top: 1px solid rgba(15, 23, 42, 0.1);
    background: rgba(255, 255, 255, 0.82);
    box-shadow: 0 -10px 30px rgba(15, 23, 42, 0.1);
    backdrop-filter: blur(20px) saturate(1.8);
  }
}

.app-tabbar-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.2rem;
  min-width: 0;
  min-height: 3.2rem;
  border-radius: 14px;
  color: #334155 !important;
  font-size: 0.68rem;
  font-weight: 750;
  text-decoration: none !important;
}

.app-tabbar-item .fa-icon {
  width: 1.15rem;
  height: 1.15rem;
  fill: currentColor;
}

.app-tabbar-item.router-link-active {
  background: rgba(16, 185, 129, 0.16);
  color: #047857 !important;
}
</style>

<style lang="scss">
// Needed because dropdown somehow doesn't properly work with scoping
.nav-item {
  .nav-link {
    color: #555 !important;
  }
}

// See "Seven pages in the bar" above: the links themselves, also a little closer.
@media (min-width: 992px) and (max-width: 1199.98px) {
  .aw-navbar .navbar-nav .nav-item .nav-link {
    padding-right: 0.3rem;
    padding-left: 0.3rem;
  }
}

html[data-dashboard-theme='bright'] .aw-navbar {
  background: linear-gradient(135deg, rgba(248, 251, 255, 0.98), rgba(255, 247, 242, 0.94)),
    linear-gradient(315deg, rgba(236, 253, 245, 0.98), rgba(239, 246, 255, 0.98));
  border-color: rgba(148, 163, 184, 0.45);
  box-shadow: 0 8px 24px rgba(15, 23, 42, 0.06);
}

html[data-dashboard-theme='bright'] .aw-navbar .nav-link,
html[data-dashboard-theme='bright'] .aw-navbar .nav-link span,
html[data-dashboard-theme='bright'] .aw-navbar .nav-link div,
html[data-dashboard-theme='bright'] .aw-navbar .fa-icon,
html[data-dashboard-theme='bright'] .aw-navbar .dropdown-toggle {
  color: #0f172a !important;
  fill: #0f172a !important;
}

html[data-dashboard-theme='bright'] .aw-navbar .nav-item:hover {
  background-color: #e0f2fe;
}

html[data-dashboard-theme='bright'] .aw-navbar .app-theme-toggle .btn-outline-secondary {
  background-color: rgba(255, 255, 255, 0.72);
  color: #0f172a;
}

html[data-dashboard-theme='bright'] .aw-navbar .app-theme-toggle .btn-outline-secondary .fa-icon {
  fill: #0f172a !important;
}

html[data-dashboard-theme='bright'] .aw-navbar .app-brand,
html[data-dashboard-theme='bright'] .aw-navbar .app-brand:hover,
html[data-dashboard-theme='bright'] .aw-navbar .app-brand:focus {
  color: #0f172a !important;
}

html[data-dashboard-theme='bright'] .aw-navbar .app-brand:hover,
html[data-dashboard-theme='bright'] .aw-navbar .app-brand:focus {
  background-color: rgba(5, 150, 105, 0.12);
}

html[data-dashboard-theme='bright'] .aw-navbar .brand-name {
  color: #0f172a !important;
}

html[data-dashboard-theme='bright'] .aw-navbar .brand-tagline {
  color: #475569 !important;
}

html[data-dashboard-theme='flower'] body {
  background: linear-gradient(rgba(255, 252, 247, 0.16), rgba(255, 247, 245, 0.26)),
    var(--focusfrog-flower-bg, url('~@/assets/focusfrog-flower-clean-bg-v2.webp')) center center /
      cover no-repeat fixed,
    #fff8f3 !important;
  color: #10213a !important;
}

html[data-dashboard-theme='flower'] .aw-navbar {
  background: linear-gradient(135deg, rgba(255, 253, 245, 0.98), rgba(239, 246, 255, 0.96)),
    linear-gradient(315deg, rgba(219, 234, 254, 0.9), rgba(255, 253, 245, 0.72));
  border-color: rgba(30, 64, 110, 0.24);
  box-shadow: 0 8px 24px rgba(15, 38, 71, 0.1);
}

html[data-dashboard-theme='flower'] .aw-container {
  position: relative;
  overflow: hidden;
  background: rgba(255, 252, 248, 0.91) !important;
  border-color: rgba(30, 64, 110, 0.28) !important;
  box-shadow: 0 24px 58px rgba(97, 57, 76, 0.16) !important;
  backdrop-filter: blur(12px) saturate(0.94);
}

html[data-dashboard-theme='flower'] .aw-container:has(.todos-page) {
  background: rgba(255, 252, 248, 0.3) !important;
  backdrop-filter: blur(9px) saturate(0.94);
}

html[data-dashboard-theme='flower'] .aw-container::before {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: radial-gradient(circle at 0 0, rgba(255, 219, 230, 0.18), transparent 24rem),
    radial-gradient(circle at 100% 100%, rgba(211, 235, 221, 0.2), transparent 26rem);
  content: '';
  pointer-events: none;
}

html[data-dashboard-theme='flower'] .aw-container > * {
  position: relative;
}

html[data-dashboard-theme='flower'] .aw-navbar .nav-link,
html[data-dashboard-theme='flower'] .aw-navbar .nav-link span,
html[data-dashboard-theme='flower'] .aw-navbar .nav-link div,
html[data-dashboard-theme='flower'] .aw-navbar .fa-icon,
html[data-dashboard-theme='flower'] .aw-navbar .dropdown-toggle {
  color: #102a4c !important;
  fill: #102a4c !important;
}

html[data-dashboard-theme='flower'] .aw-navbar .nav-item:hover {
  background-color: rgba(219, 234, 254, 0.72);
}

html[data-dashboard-theme='flower'] .aw-navbar .app-theme-toggle .btn-outline-secondary {
  border-color: rgba(30, 64, 110, 0.42);
  background-color: rgba(255, 253, 245, 0.94);
  color: #102a4c;
}

html[data-dashboard-theme='flower'] .aw-navbar .app-theme-toggle .btn-outline-secondary .fa-icon {
  fill: #102a4c !important;
}

html[data-dashboard-theme='flower'] .aw-navbar .app-theme-toggle .btn-primary {
  border-color: #ec4899;
  background: #ec4899;
  color: #ffffff !important;
}

html[data-dashboard-theme='flower'] .aw-navbar .app-brand,
html[data-dashboard-theme='flower'] .aw-navbar .app-brand:hover,
html[data-dashboard-theme='flower'] .aw-navbar .app-brand:focus {
  color: #102a4c !important;
}

html[data-dashboard-theme='flower'] .aw-navbar .app-brand:hover,
html[data-dashboard-theme='flower'] .aw-navbar .app-brand:focus {
  background-color: rgba(219, 234, 254, 0.56);
}

html[data-dashboard-theme='flower'] .aw-navbar .brand-name {
  color: #102a4c !important;
}

html[data-dashboard-theme='flower'] .aw-navbar .brand-tagline {
  color: #38506f !important;
}

html[data-dashboard-theme='flower'] .aw-navbar .brand-logo {
  border-color: rgba(30, 64, 110, 0.28);
  background: linear-gradient(135deg, #fffdf4 0%, #ffffff 56%, #fdf2f8 100%);
}

html[data-dashboard-theme='flower'] .btn-primary {
  border-color: #047857 !important;
  background-color: #047857 !important;
  color: #ffffff !important;
}

html[data-dashboard-theme='flower'] .btn-outline-secondary,
html[data-dashboard-theme='flower'] .btn-outline-primary,
html[data-dashboard-theme='flower'] .btn-outline-dark {
  border-color: rgba(30, 64, 110, 0.44) !important;
  background-color: rgba(255, 253, 245, 0.94) !important;
  color: #102a4c !important;
}

html[data-dashboard-theme='flower'] .btn-outline-secondary:hover,
html[data-dashboard-theme='flower'] .btn-outline-primary:hover,
html[data-dashboard-theme='flower'] .btn-outline-dark:hover {
  border-color: rgba(30, 64, 110, 0.56) !important;
  background-color: #dbeafe !important;
  color: #102a4c !important;
}

html[data-dashboard-theme='flower'] .todos-page,
html[data-dashboard-theme='flower'] .settings-layout,
html[data-dashboard-theme='flower'] .settings-title,
html[data-dashboard-theme='flower'] .modal-content {
  color: #10213a !important;
}

html[data-dashboard-theme='flower'] .todos-page h3,
html[data-dashboard-theme='flower'] .todos-page h5,
html[data-dashboard-theme='flower'] .settings-title,
html[data-dashboard-theme='flower'] .settings-section__title,
html[data-dashboard-theme='flower'] .modal-title {
  color: #071b33 !important;
}

html[data-dashboard-theme='flower'] .text-muted,
html[data-dashboard-theme='flower'] .todo-card-meta,
html[data-dashboard-theme='flower'] .todo-card-notes,
html[data-dashboard-theme='flower'] .todo-mini-meta,
html[data-dashboard-theme='flower'] .todo-matrix-axis,
html[data-dashboard-theme='flower'] .todo-plan-subtle,
html[data-dashboard-theme='flower'] .todo-drag-handle,
html[data-dashboard-theme='flower'] .todo-calendar-lane-label,
html[data-dashboard-theme='flower'] .todo-empty,
html[data-dashboard-theme='flower'] .settings-content .text-muted,
html[data-dashboard-theme='flower'] .settings-content small,
html[data-dashboard-theme='flower'] .settings-section .form-text {
  color: #38506f !important;
  opacity: 1 !important;
}

html[data-dashboard-theme='flower'] .todo-section,
html[data-dashboard-theme='flower'] .todo-plan-view,
html[data-dashboard-theme='flower'] .todo-plan-panel,
html[data-dashboard-theme='flower'] .todo-plan-card,
html[data-dashboard-theme='flower'] .todo-plan-choice,
html[data-dashboard-theme='flower'] .todo-calendar-view,
html[data-dashboard-theme='flower'] .todo-matrix-view,
html[data-dashboard-theme='flower'] .todo-matrix-quadrant,
html[data-dashboard-theme='flower'] .todo-matrix-card,
html[data-dashboard-theme='flower'] .todo-card,
html[data-dashboard-theme='flower'] .todo-mini-card,
html[data-dashboard-theme='flower'] .todo-check-button,
html[data-dashboard-theme='flower'] .todo-priority-flag,
html[data-dashboard-theme='flower'] .modal-content {
  border-color: rgba(30, 64, 110, 0.32) !important;
  background: rgba(255, 253, 245, 0.97) !important;
  color: #10213a !important;
}

html[data-dashboard-theme='flower'] .todos-page .todo-section,
html[data-dashboard-theme='flower'] .todos-page .todo-plan-view,
html[data-dashboard-theme='flower'] .todos-page .todo-calendar-view,
html[data-dashboard-theme='flower'] .todos-page .todo-matrix-view {
  background: rgba(255, 253, 245, 0.68) !important;
  backdrop-filter: blur(6px) saturate(0.96);
}

html[data-dashboard-theme='flower'] .todos-page .todo-plan-panel,
html[data-dashboard-theme='flower'] .todos-page .todo-matrix-quadrant {
  background: rgba(255, 253, 245, 0.9) !important;
}

html[data-dashboard-theme='flower'] .todo-card--upcoming,
html[data-dashboard-theme='flower'] .todo-matrix-quadrant--delegate {
  background: #f8fbff !important;
}

html[data-dashboard-theme='flower'] .todo-card--due,
html[data-dashboard-theme='flower'] .todo-plan-panel--selected,
html[data-dashboard-theme='flower'] .todo-calendar-day-header--today {
  background: linear-gradient(
    180deg,
    rgba(239, 246, 255, 0.96),
    rgba(255, 253, 245, 0.98)
  ) !important;
}

html[data-dashboard-theme='flower'] .todo-check-button,
html[data-dashboard-theme='flower'] .todo-check-button--action,
html[data-dashboard-theme='flower'] .todo-check-button--mini {
  border-color: rgba(16, 185, 129, 0.58) !important;
  background: #ffffff !important;
  color: #ffffff !important;
}

html[data-dashboard-theme='flower'] .todo-check-button:hover,
html[data-dashboard-theme='flower'] .todo-check-button:focus {
  border-color: #047857 !important;
  background: #ecfdf5 !important;
  box-shadow: 0 0 0 4px rgba(16, 185, 129, 0.14) !important;
}

html[data-dashboard-theme='flower'] .todo-check-button--complete,
html[data-dashboard-theme='flower'] .todo-check-button--done {
  border-color: #047857 !important;
  background: #047857 !important;
  color: #ffffff !important;
}

html[data-dashboard-theme='flower'] .todo-count,
html[data-dashboard-theme='flower'] .todo-plan-index {
  background: #ecfdf5 !important;
  color: #047857 !important;
}

html[data-dashboard-theme='flower'] .todo-plan-card--frog .todo-plan-index,
html[data-dashboard-theme='flower'] .todo-frog-badge {
  border-color: #ec4899 !important;
  background: #fdf2f8 !important;
  color: #9d174d !important;
}

html[data-dashboard-theme='flower'] .custom-control-label::before {
  border-color: rgba(16, 185, 129, 0.56) !important;
  background-color: #fffdf5 !important;
}

html[data-dashboard-theme='flower'] .custom-control-label::after {
  background-color: #ffffff !important;
}

html[data-dashboard-theme='flower'] .custom-control-input:checked ~ .custom-control-label::before {
  border-color: #047857 !important;
  background-color: #047857 !important;
}

html[data-dashboard-theme='flower'] .custom-control-input:focus ~ .custom-control-label::before {
  box-shadow: 0 0 0 0.2rem rgba(16, 185, 129, 0.22) !important;
}

html[data-dashboard-theme='flower'] .custom-switch .custom-control-label::before {
  background-color: #fdf2f8 !important;
  border-color: rgba(236, 72, 153, 0.46) !important;
}

html[data-dashboard-theme='flower']
  .custom-switch
  .custom-control-input:checked
  ~ .custom-control-label::before {
  background-color: #047857 !important;
  border-color: #047857 !important;
}

html[data-dashboard-theme='flower'] .settings-nav .nav-link {
  color: #38506f !important;
}

html[data-dashboard-theme='flower'] .settings-nav .nav-link:hover {
  background-color: #dbeafe !important;
  color: #102a4c !important;
}

html[data-dashboard-theme='flower'] .settings-nav .nav-link.active,
html[data-dashboard-theme='flower'] .settings-nav .nav-link.active:hover {
  background-color: #047857 !important;
  color: #ffffff !important;
}

html[data-dashboard-theme='contrast'] .aw-navbar {
  background: #0f131a;
  border-color: #ffffff;
}

html[data-dashboard-theme='contrast'] .aw-navbar .nav-link,
html[data-dashboard-theme='contrast'] .aw-navbar .nav-link span,
html[data-dashboard-theme='contrast'] .aw-navbar .nav-link div,
html[data-dashboard-theme='contrast'] .aw-navbar .fa-icon,
html[data-dashboard-theme='contrast'] .aw-navbar .dropdown-toggle {
  color: #ffffff !important;
  fill: #ffffff !important;
}

html[data-dashboard-theme='contrast'] .aw-navbar .nav-item:hover {
  background-color: #343a40;
}

html[data-dashboard-theme='contrast'] .aw-navbar .app-theme-toggle .btn-outline-secondary {
  border-color: #ffffff;
  background-color: #151922;
  color: #ffffff;
}

html[data-dashboard-theme='contrast'] .aw-navbar .app-theme-toggle .btn-primary {
  border-color: #ffffff;
}

html[data-dashboard-theme='contrast'] .aw-navbar .app-brand,
html[data-dashboard-theme='contrast'] .aw-navbar .app-brand:hover,
html[data-dashboard-theme='contrast'] .aw-navbar .app-brand:focus {
  color: #ffffff !important;
}

html[data-dashboard-theme='contrast'] .aw-navbar .app-brand:hover,
html[data-dashboard-theme='contrast'] .aw-navbar .app-brand:focus {
  background-color: rgba(255, 255, 255, 0.12);
}

html[data-dashboard-theme='contrast'] .aw-navbar .brand-name,
html[data-dashboard-theme='contrast'] .aw-navbar .brand-tagline {
  color: #ffffff !important;
}

html[data-dashboard-theme='contrast'] .aw-navbar .brand-logo {
  border-color: #ffffff;
  background: linear-gradient(135deg, #ffffff 0%, #f8fafc 58%, #eff6ff 100%);
}

html[data-dashboard-theme='contrast'] .badge-info {
  border: 1px solid #93c5fd !important;
  background-color: #1d4ed8 !important;
  color: #ffffff !important;
}

html[data-dashboard-theme='contrast'] .settings-content .text-muted,
html[data-dashboard-theme='contrast'] .settings-content small,
html[data-dashboard-theme='contrast'] .settings-section .form-text,
html[data-dashboard-theme='contrast'] .settings-section .text-muted,
html[data-dashboard-theme='contrast'] .settings-section .col-form-label,
html[data-dashboard-theme='contrast'] .settings-section legend {
  color: #dbeafe !important;
  opacity: 1 !important;
}

html[data-dashboard-theme='flower'] .todos-page .todo-calendar-view {
  background: rgba(255, 253, 245, 0.68) !important;
  border-color: rgba(167, 103, 127, 0.28) !important;
}

html[data-dashboard-theme='flower'] .todos-page .todo-calendar-grid {
  background: rgba(255, 247, 243, 0.48) !important;
  border-color: rgba(167, 103, 127, 0.34) !important;
  box-shadow: 0 14px 34px rgba(112, 64, 82, 0.11) !important;
}

html[data-dashboard-theme='flower'] .todos-page .todo-calendar-day {
  background: rgba(255, 251, 246, 0.58) !important;
  border-color: rgba(167, 103, 127, 0.24) !important;
}

html[data-dashboard-theme='flower'] .todos-page .todo-calendar-day:nth-child(even) {
  background: rgba(252, 244, 249, 0.56) !important;
}

html[data-dashboard-theme='flower'] .todos-page .todo-calendar-day-header {
  background: linear-gradient(
    145deg,
    rgba(255, 247, 242, 0.94),
    rgba(249, 235, 243, 0.86)
  ) !important;
  border-color: rgba(167, 103, 127, 0.26) !important;
  color: #17324d !important;
}

html[data-dashboard-theme='flower'] .todos-page .todo-calendar-day-header span {
  color: #8f5268 !important;
  font-weight: 800;
}

html[data-dashboard-theme='flower'] .todos-page .todo-calendar-day-header strong {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 1.8rem;
  min-height: 1.8rem;
  border: 1px solid rgba(16, 185, 129, 0.24);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.58);
  color: #176b54 !important;
}

html[data-dashboard-theme='flower'] .todos-page .todo-calendar-day-header--today {
  background: linear-gradient(
    145deg,
    rgba(225, 248, 236, 0.95),
    rgba(255, 232, 241, 0.9)
  ) !important;
}

html[data-dashboard-theme='flower'] .todos-page .todo-calendar-lane {
  background: rgba(255, 253, 249, 0.26) !important;
  border-color: rgba(167, 103, 127, 0.2) !important;
}

html[data-dashboard-theme='flower'] .todos-page .todo-calendar-lane:hover {
  background: rgba(229, 248, 238, 0.58) !important;
}

html[data-dashboard-theme='flower'] .todos-page .todo-calendar-lane--over {
  background: rgba(219, 245, 232, 0.72) !important;
  box-shadow: inset 0 0 0 2px rgba(16, 185, 129, 0.62) !important;
}

html[data-dashboard-theme='flower'] .todos-page .todo-calendar-lane-label {
  color: #8f5268 !important;
  letter-spacing: 0.035em;
}

html[data-dashboard-theme='flower'] .todos-page .todo-calendar-view .todo-mini-card {
  background: rgba(255, 253, 249, 0.88) !important;
  border-color: rgba(167, 103, 127, 0.28) !important;
  box-shadow: 0 6px 16px rgba(103, 61, 78, 0.1) !important;
  color: #17324d !important;
  backdrop-filter: blur(5px);
}

html[data-dashboard-theme='flower'] .todos-page .todo-calendar-view .todo-mini-card:hover {
  border-color: rgba(16, 185, 129, 0.52) !important;
  box-shadow: 0 9px 20px rgba(103, 61, 78, 0.15) !important;
}

html[data-dashboard-theme='flower'] .todos-page .todo-calendar-view .todo-mini-meta,
html[data-dashboard-theme='flower'] .todos-page .todo-calendar-view .todo-drag-handle {
  color: #536882 !important;
}

html[data-dashboard-theme='flower'] .todos-page .todo-calendar-scroll {
  scrollbar-color: rgba(190, 112, 143, 0.58) rgba(255, 247, 243, 0.45);
}

html[data-dashboard-theme='flower'] .todos-page .todo-calendar-scroll::-webkit-scrollbar {
  height: 0.7rem;
}

html[data-dashboard-theme='flower'] .todos-page .todo-calendar-scroll::-webkit-scrollbar-track {
  border-radius: 999px;
  background: rgba(255, 247, 243, 0.45);
}

html[data-dashboard-theme='flower'] .todos-page .todo-calendar-scroll::-webkit-scrollbar-thumb {
  border: 2px solid rgba(255, 247, 243, 0.62);
  border-radius: 999px;
  background: linear-gradient(90deg, rgba(16, 185, 129, 0.62), rgba(236, 72, 153, 0.55));
}
</style>
