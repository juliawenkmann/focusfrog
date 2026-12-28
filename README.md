<p align="center">
  <img src="static/focusfrog-frog-eaten.png" width="180" alt="FocusFrog dead frog mascot" />
</p>

<h1 align="center">FocusFrog</h1>

<p align="center">
  <strong>Local-first time tracking, day planning, and Pomodoro focus built on ActivityWatch.</strong>
</p>

<p align="center">
  See how your laptop time is spent, plan what matters today, and stay on track without sending your data to a cloud service.
</p>

<p align="center">
  <a href="https://github.com/juliawenkmann/focusfrog/releases/latest/download/FocusFrog-macOS.zip">
    <img alt="Download FocusFrog for macOS" src="https://img.shields.io/badge/Download_for_macOS-059669?style=for-the-badge&logo=apple&logoColor=white" />
  </a>
  <a href="https://github.com/juliawenkmann/focusfrog/releases/latest/download/FocusFrog-win32.zip">
    <img alt="Download FocusFrog for Windows" src="https://img.shields.io/badge/Download_for_Windows-2563eb?style=for-the-badge&logo=windows&logoColor=white" />
  </a>
</p>

<p align="center">
  <sub>Downloads are provided through GitHub Releases. FocusFrog runs on top of a local ActivityWatch installation.</sub>
</p>

---

## What It Is

FocusFrog is a custom web UI for ActivityWatch. It keeps ActivityWatch's local time-tracking foundation, then adds a more opinionated daily workflow:

- understand work vs. non-work time at a glance
- inspect exactly when different kinds of activity happened
- plan today's todos in order
- choose the one task to do first
- keep a visual bucket list of bigger dreams
- run Pomodoro sessions with gentle distraction nudges

It is meant to feel like a quiet personal dashboard: useful enough for daily use, but not loud or gamified for its own sake.

## Fork Notice

FocusFrog is a fork/customization of the ActivityWatch web interface. It is built on top of the open-source ActivityWatch project and keeps the same local tracking foundation.

- Upstream project: [activitywatch/activitywatch](https://github.com/activitywatch/activitywatch)
- Web UI base: [ActivityWatch/aw-webui](https://github.com/ActivityWatch/aw-webui)
- License: MPL-2.0, inherited from ActivityWatch aw-webui

## Screenshots

### Hours Dashboard

Work, life, active total, work-life balance, pie charts, and Today timelines.

![FocusFrog hours dashboard](docs/screenshots/hours-dashboard.jpg)

### Timeline

A day-level timetable that groups activity into readable category blocks.

![FocusFrog timeline timetable](docs/screenshots/timeline-timetable.jpg)

### Todos And Planning

Plan the day, order todos, and pick the first important task to handle.

![FocusFrog plan day view](docs/screenshots/todos-plan-day.jpg)

<table>
  <tr>
    <td width="50%">
      <strong>Calendar</strong><br />
      <img src="docs/screenshots/todos-calendar.jpg" alt="FocusFrog todo calendar" />
    </td>
    <td width="50%">
      <strong>Eisenhower Matrix</strong><br />
      <img src="docs/screenshots/todos-eisenhower.jpg" alt="FocusFrog Eisenhower matrix" />
    </td>
  </tr>
</table>

### Pomodoro

A focus timer with work and break modes, session history, and a distraction reminder when tracked activity looks off-task.

![FocusFrog Pomodoro view](docs/screenshots/pomodoro.jpg)

## Highlights

### Time That Is Actually Useful

The Hours page turns ActivityWatch events into a practical work dashboard:

- Today, Week, and Since recording ranges
- Monday-to-Sunday week view
- work, not-work, and active-total summaries
- a weighted work-life balance scale where life is every elapsed hour not counted as work
- work vs. not-work pie chart
- work sub-category pie chart
- cumulative Today chart showing how work builds over the day
- hourly Today chart showing how much work happened in each hour
- detailed report and raw data links when you need to inspect the source

### A Timeline You Can Read

The Timeline page is built for answering "when did I do what?" without opening raw event tables.

- full-day vertical timetable
- half-hour anchors
- category-colored activity blocks
- summarized repeated activity
- day selector for moving through history

### Todos With Multiple Views

Todos are stored locally in the browser and can be viewed in the shape that fits the moment.

- Plan day view for choosing today's work
- List view for due and upcoming tasks
- Calendar view for moving tasks between morning, afternoon, evening, and anytime
- Eisenhower matrix for urgent/important sorting
- recurring todos
- modal todo editor that opens only when needed
- drag-and-drop movement between calendar lanes and matrix quadrants

### Frog Of The Day

The planning view keeps one task visually front and center. Drag a todo into the frog card, or let the first planned todo become the default. Completing it gives a small visual reward and keeps the frog done for the rest of the day.

### Vision Board And Bucket List

The Vision page keeps longer-term dreams separate from daily todos. Add a title, a note, and an optional background photo, then mark the dream achieved when it becomes real. Board data and uploaded photos stay in FocusFrog's local app storage.

### Pomodoro That Uses Your Activity

The Pomodoro page is connected to the same categorization logic as the time dashboard.

- focus, short break, and long break modes
- session labels
- recent session history
- flower animation while a timer runs
- optional distraction popup when current activity looks like non-work during a focus session

### Themes

FocusFrog includes three visual modes:

- bright mode for everyday use
- contrast mode for stronger readability
- flower mode with a softer decorative background

The theme switcher is global, so Hours, Timeline, Pomodoro, Todos, and Settings stay consistent.

## How It Works

FocusFrog reads local ActivityWatch buckets, especially:

- `aw-watcher-window` for active app/window events
- `aw-watcher-afk` for filtering out away time

Those events are categorized into useful groups such as programming, planning, writing, email, messages and calls, social media, food, and uncategorized work. The UI then uses those categories across charts, timelines, Pomodoro distraction checks, and reports.

For reading-heavy work, FocusFrog adds a small AFK grace window after active input so the dashboard is less strict than raw keyboard/mouse activity alone.

The work-life balance scale treats work as tracked work time. Everything else in the selected elapsed period is life. Life is weighted by `40 / (168 - 40) = 0.31`, so a full week balances at 40 hours of work and 128 hours of life.

## Quick Start

FocusFrog's source tooling and local app server require Node.js 20 or newer.

Start ActivityWatch first:

```bash
aw-qt
```

Then run the web UI:

```bash
npm install
npm run serve
```

Open:

```text
http://127.0.0.1:27180
```

For a production build:

```bash
npm run build
```

The built files are written to `dist/`.

Vision Board photo uploads use FocusFrog's local app server. To test them from source, build first and run `npm run start:app`; the hot-reload development server only provides the web UI.

## Clickable macOS App

You can package FocusFrog as a small macOS app bundle:

```bash
npm run package:mac
```

This creates:

```text
dist/FocusFrog.app
```

Double-clicking `FocusFrog.app` opens the FocusFrog dashboard. The app bundle includes the production web UI and starts a small background LaunchAgent server on `http://127.0.0.1:27180`. That server proxies `/api` requests to ActivityWatch, so the Dock icon does not need to stay open.

The launcher tries to start or reuse ActivityWatch from common locations, including `/Applications/ActivityWatch.app`. ActivityWatch still owns the actual tracking and local database; FocusFrog is the dashboard and planning interface on top.

The app icon is generated from `static/logo.png`.

## Native macOS Widget

FocusFrog also has a real WidgetKit widget scaffold in `native/macos-widget/`. It shows today's work, not-work, active total, and a small pie chart directly in macOS widgets.

Build the normal app first so the local server includes the widget data endpoint:

```bash
npm run package:mac
```

Then build the native widget host app:

```bash
npm run package:mac-widget
```

Full Xcode is required for this step; Apple's Command Line Tools alone cannot package WidgetKit extensions. After building, run `dist/FocusFrogNative.app` once, then open Notification Center or Control-click the Desktop, choose `Edit Widgets`, search for `FocusFrog`, and add the small or medium widget.

The native widget reads only from the local FocusFrog server at `http://127.0.0.1:27180/focusfrog-widget-summary`, so the regular FocusFrog app/server must be running for live values.

## Portable Windows Package

You can also build a portable Windows package:

```bash
npm run package:windows
```

This creates:

```text
dist/FocusFrog-win32/
dist/FocusFrog-win32.zip
```

On Windows, unzip the package and run `FocusFrog.cmd`. The launcher starts the local FocusFrog server, opens `http://127.0.0.1:27180/#/home`, and proxies ActivityWatch API requests to the local ActivityWatch server.

The Windows package requires Node.js 20 or newer on `PATH` and an installed or running ActivityWatch. FocusFrog todos and planning state are stored in `%APPDATA%\FocusFrog\storage.json`.

## Using It With ActivityWatch

If you want to use a built version with your normal ActivityWatch install, copy the `dist/` assets into the static web directory used by your ActivityWatch server, or point `aw-server-rust` at the build output:

```bash
aw-server-rust --webpath /path/to/aw-webui/dist
```

If you are developing against a local ActivityWatch server, the dev server proxies API requests to the local backend.

Static `aw-server-rust` hosting does not expose FocusFrog's photo-storage endpoint. Use the packaged app or `npm run build && npm run start:app` for Vision Board photo uploads.

## FocusFrog On Your Phone

FocusFrog also runs as a hosted web app for the phone, like Tree Tracker and CampusGarden: sign in once per device and your data stays in sync between the Mac and the phone through Firebase.

- **What syncs:** todos, projects, the day plan and frog, time blocks, manual work, the vision board (with downscaled photos), the theme, and your daily and weekly work sums.
- **Hours on the phone** shows the sums the Mac sends while FocusFrog is open there (every few minutes). The phone does no tracking of its own.
- **Works offline:** the phone keeps a copy and uploads changes once it is back online. When two devices change the same todo, the newer change wins.
- **Install it:** iPhone: Safari → Share → *Add to Home Screen*. Android: Chrome menu → *Install app*.
- **On the Mac:** click the lock in the top bar and sign in. The first sign-in uploads what is in `storage.json`; FocusFrog keeps writing `storage.json` too, as a local backup.

Only the owner account can read or write anything (`firebase/firestore.rules`). Window titles, URLs and app names never leave the Mac: the cloud only accepts time sums.

| Collection (under `users/{uid}`) | Contents | Written by |
| --- | --- | --- |
| `todos`, `todoProjects`, `timeBlocks`, `manualWork` | One document per item; deletes kept as tombstones | Mac and phone |
| `visionItems`, `visionImages` | Dreams with their order; photos at most 1280 px | Mac and phone |
| `lifeEvents` | The Calendar's own entries (a word, a colour, a photo). Their photos are in `visionImages` as `calendar-…`, at most 1600 px, and only there | Mac and phone |
| `calendarMonths` | What the Calendar imports from the Mac's calendars, a document for each month: for the phone | Mac |
| `state` | Day plan, frog, shared settings | Mac and phone |
| `days`, `weeks` | Daily and weekly work sums | Mac |

Commands:

```bash
npm run build:cloud       # phone build into dist-cloud/
npm run deploy:cloud      # build and publish to Cloudflare (needs `npx wrangler login`)
npm run deploy:firebase   # publish the security rules and sign-in settings
npm run emulators         # local Firebase emulators for testing
npm run seed:emulator     # test account for the emulators
npm run test:rules        # security-rule tests
```

To test without touching real data, start the emulators, run `npm run seed:emulator`, and open the app with `?firebase-emulator=1` (only on `127.0.0.1` or `localhost`). The Firebase project's public web configuration lives in `src/sync/config.ts`; until it is set, FocusFrog runs without the cloud, exactly as before. Design notes and status: `docs/phone-plan.md`.

## Privacy

FocusFrog is local-first. It reads from your local ActivityWatch server and does not require an account. Your time data, todos, planning state, vision-board entries, and uploaded photos stay on your machine unless you choose to export or publish them yourself.

If you sign in to phone sync, your todos, plans, dreams (with downscaled photos), time blocks and daily work sums are stored in your own Firebase project, readable only by your account. Raw tracking data — window titles, URLs, app names — never leaves the Mac.

## Development

Common commands:

```bash
npm run serve
npm run build
npm test
npm run package:mac
npm run package:windows
```

The app is built with Vue 2, BootstrapVue, Pinia, and the ActivityWatch client APIs.

## Credits

FocusFrog is built on top of [ActivityWatch](https://activitywatch.net/) and the original `aw-webui` project. ActivityWatch provides the local tracking foundation; FocusFrog adds the focused dashboard, planning, theme, and Pomodoro workflow on top.
