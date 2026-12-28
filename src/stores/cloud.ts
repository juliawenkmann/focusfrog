import { defineStore } from 'pinia';
import { connectCloudSettings } from '~/stores/settings';
import {
  cloudState,
  CloudSnapshot,
  CloudStatus,
  createAccount,
  onCloudState,
  sendPasswordReset,
  signIn,
  signOut,
  startCloud,
} from '~/sync/cloud';
import { IS_CLOUD_BUILD } from '~/sync/config';
import { startBirthdayTodos } from '~/sync/birthdayTodos';
import { startCalendarCopy } from '~/sync/calendarCopy';
import { startDaySumUploads } from '~/sync/daySums';
import { startMacBridge } from '~/sync/macBridge';
import { startVisionImageBackfill } from '~/sync/visionImages';

const USABLE: CloudStatus[] = ['synced', 'saving', 'waiting', 'offline'];

const LABELS: Record<CloudStatus, string> = {
  off: 'Cloud off',
  starting: 'Connecting…',
  signedOut: 'Not signed in',
  notAllowed: 'This account cannot use FocusFrog',
  synced: 'Synced',
  saving: 'Saving…',
  waiting: 'Not sent yet — changes wait on this device',
  offline: 'Offline — changes wait on this device',
  error: 'Cloud problem',
};

// The cloud sign-in state for the interface (profile button, sign-in screen on the phone).
export const useCloudStore = defineStore('cloud', {
  state: (): CloudSnapshot => ({ ...cloudState() }),
  getters: {
    available: (state): boolean => state.status !== 'off',
    // The owner is signed in, so the app's pages can show.
    canUse: (state): boolean => USABLE.includes(state.status),
    signedIn: (state): boolean => USABLE.includes(state.status) || state.status === 'notAllowed',
    statusLabel: (state): string => LABELS[state.status],
  },
  actions: {
    // Phone sync for the whole app; called once at start. Does nothing until FocusFrog
    // has a cloud project (or the emulators are requested).
    start() {
      onCloudState(snapshot => this.$patch(snapshot));
      void startCloud();
      connectCloudSettings();
      startBirthdayTodos();
      startCalendarCopy();
      if (!IS_CLOUD_BUILD) {
        startDaySumUploads();
        startVisionImageBackfill();
      } else {
        // Opened on the Mac, the hosted FocusFrog sends the Mac's day sums itself.
        startMacBridge();
      }
    },
    signIn,
    createAccount,
    sendPasswordReset,
    signOut,
  },
});
