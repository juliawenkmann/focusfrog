// The photos of the owner's own calendar entries (util/lifeEvents.ts). They live only in the
// owner's cloud, in the vision board's photo store under ids like calendar-<uuid> (the same
// document shape, so the security rules need no change): never in the app's files, on the
// hosted site or on GitHub. Without a sign-in there are no photos.
import Vue from 'vue';
import { cloudUserId, deleteCloudImage, queueCloudImage, readCloudImage } from '~/sync/cloud';
import { base64ToBlob, resizeImageForCloud } from '~/util/imageResize';
import type { ResizedImage } from '~/util/imageResize';
import { isCalendarPhotoId, newCalendarPhotoId } from '~/util/lifeEvents';

// Large enough for a cover across the week, small enough for one cloud document.
const MAX_SIDE = 1600;

// Reactive: a blob: url for each photo that has arrived, so the calendar shows it as it comes.
export const calendarPhotos = Vue.observable({ urls: {} as Record<string, string> });

const asked = new Set<string>();

function show(id: string, image: ResizedImage) {
  Vue.set(calendarPhotos.urls, id, URL.createObjectURL(base64ToBlob(image.data, image.mimeType)));
}

export const canKeepPhotos = () => Boolean(cloudUserId());

// Asks the cloud for these photos, each once; they appear in calendarPhotos.urls.
export function loadCalendarPhotos(ids: string[]): void {
  if (!cloudUserId()) return;
  ids.filter(isCalendarPhotoId).forEach(id => {
    if (asked.has(id)) return;
    asked.add(id);
    void readCloudImage(id).then(image => {
      if (image) show(id, image);
      // Not there (yet): the next look asks again.
      else asked.delete(id);
    });
  });
}

// Shrinking a camera's photo takes a moment: it starts when the photo is picked, so that it
// is done by the time the entry is saved.
const shrunk = new WeakMap<File, Promise<ResizedImage>>();

export function prepareCalendarPhoto(file: File): Promise<ResizedImage> {
  let image = shrunk.get(file);
  if (!image) {
    image = resizeImageForCloud(file, MAX_SIDE);
    // Whoever saves the entry says what went wrong.
    image.catch(() => undefined);
    shrunk.set(file, image);
  }
  return image;
}

// Adds a photo: it shows at once and is on its way to the owner's cloud. `stored` settles
// when the cloud has it (or refused it); nobody has to wait for that.
export async function addCalendarPhoto(file: File): Promise<{ id: string; stored: Promise<void> }> {
  if (!cloudUserId()) throw new Error('Sign in (the profile, top right) to add a photo.');
  let resized: ResizedImage;
  try {
    resized = await prepareCalendarPhoto(file);
  } catch (error) {
    const tooLarge = error instanceof Error && error.message.includes('too large');
    throw new Error(
      tooLarge
        ? 'This photo is too large. Please choose a smaller one.'
        : `FocusFrog cannot read “${file.name}”. Try a JPEG, PNG or WebP photo.`
    );
  }
  const id = newCalendarPhotoId();
  const queued = await queueCloudImage(id, resized);
  if (!queued) throw new Error('FocusFrog could not save this photo. Are you signed in?');
  asked.add(id);
  show(id, resized);
  return { id, stored: queued.stored };
}

// Deletes a photo with its entry (or when another photo takes its place).
export async function removeCalendarPhoto(id: string): Promise<void> {
  if (!isCalendarPhotoId(id)) return;
  const url = calendarPhotos.urls[id];
  if (url) URL.revokeObjectURL(url);
  Vue.delete(calendarPhotos.urls, id);
  asked.delete(id);
  await deleteCloudImage(id);
}
