// Security-rule tests. Run with `npm run test:rules` (starts a Firestore emulator).
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, test } from 'node:test';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc } from 'firebase/firestore';

// Must match isOwner() in firebase/firestore.rules.
const OWNER_UID = 'lAsGU1pK6AX2CHl408knqFYtLYq2';
const OWNER_EMAIL = 'juliawenkmann@gmail.com';
let env;

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-focusfrog',
    firestore: {
      rules: readFileSync(new URL('../../firebase/firestore.rules', import.meta.url), 'utf8'),
    },
  });
});

after(async () => {
  await env.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
});

const owner = () => env.authenticatedContext(OWNER_UID, { email: OWNER_EMAIL }).firestore();
const ownerDoc = (...path) => doc(owner(), 'users', OWNER_UID, ...path);

const todoDoc = (id = 'todo-1', overrides = {}) => ({
  item: { id, title: 'Write the paper', completed: false },
  updatedAt: '2026-11-05T10:00:00.000Z',
  deletedAt: null,
  device: 'mac-1',
  ...overrides,
});

const sums = {
  activeDuration: 3600,
  workDuration: 3000,
  notWorkDuration: 600,
  categoryDurations: [{ category: ['Work', 'Programming'], duration: 3000 }],
  computedAt: '2026-11-05T10:00:00.000Z',
};

async function seed(path, data) {
  await env.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), ...path), data);
  });
}

describe('only the owner sees FocusFrog data', () => {
  test('the owner can write and read their todos', async () => {
    await assertSucceeds(setDoc(ownerDoc('todos', 'todo-1'), todoDoc()));
    await assertSucceeds(getDoc(ownerDoc('todos', 'todo-1')));
    await assertSucceeds(getDocs(collection(owner(), 'users', OWNER_UID, 'todos')));
  });

  test('signed-out visitors can read nothing', async () => {
    await seed(['users', OWNER_UID, 'todos', 'todo-1'], todoDoc());
    const visitor = env.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(visitor, 'users', OWNER_UID, 'todos', 'todo-1')));
    await assertFails(getDocs(collection(visitor, 'users', OWNER_UID, 'todos')));
  });

  test('another account can neither read nor write the owner data', async () => {
    await seed(['users', OWNER_UID, 'todos', 'todo-1'], todoDoc());
    const stranger = env
      .authenticatedContext('stranger-uid', { email: 'someone@example.com' })
      .firestore();
    await assertFails(getDoc(doc(stranger, 'users', OWNER_UID, 'todos', 'todo-1')));
    await assertFails(getDocs(collection(stranger, 'users', OWNER_UID, 'todos')));
    await assertFails(
      setDoc(doc(stranger, 'users', OWNER_UID, 'todos', 'todo-2'), todoDoc('todo-2'))
    );
  });

  test('another account cannot use FocusFrog for its own data either', async () => {
    const stranger = env
      .authenticatedContext('stranger-uid', { email: 'someone@example.com' })
      .firestore();
    await assertFails(setDoc(doc(stranger, 'users', 'stranger-uid', 'todos', 't'), todoDoc('t')));
  });

  test('the owner email on someone else uid is not enough', async () => {
    const impostor = env.authenticatedContext('impostor-uid', { email: OWNER_EMAIL }).firestore();
    await seed(['users', OWNER_UID, 'todos', 'todo-1'], todoDoc());
    await assertFails(getDoc(doc(impostor, 'users', OWNER_UID, 'todos', 'todo-1')));
  });

  test('a new account with the owner email gets no space of its own', async () => {
    const impostor = env.authenticatedContext('impostor-uid', { email: OWNER_EMAIL }).firestore();
    await assertFails(setDoc(doc(impostor, 'users', 'impostor-uid', 'todos', 't'), todoDoc('t')));
    await assertFails(getDocs(collection(impostor, 'users', 'impostor-uid', 'todos')));
  });

  test('collections outside the allowed list are refused', async () => {
    await assertFails(setDoc(ownerDoc('secrets', 'x'), todoDoc('x')));
    await assertFails(setDoc(doc(owner(), 'shared', 'x'), { value: 1 }));
  });
});

describe('item documents', () => {
  test('a tombstone keeps a deleted todo deleted', async () => {
    await assertSucceeds(
      setDoc(ownerDoc('todos', 'todo-1'), todoDoc('todo-1', { deletedAt: '2026-11-05T11:00:00Z' }))
    );
  });

  test('the item id must match the document id', async () => {
    await assertFails(setDoc(ownerDoc('todos', 'todo-2'), todoDoc('todo-1')));
  });

  test('unexpected top-level fields are refused', async () => {
    await assertFails(setDoc(ownerDoc('todos', 'todo-1'), { ...todoDoc(), url: 'https://x' }));
  });

  test('dreams carry their board position', async () => {
    await assertSucceeds(
      setDoc(ownerDoc('visionItems', 'dream-1'), { ...todoDoc('dream-1'), position: 3 })
    );
  });

  test('an older offline edit cannot overwrite a newer one', async () => {
    await seed(
      ['users', OWNER_UID, 'todos', 'todo-1'],
      todoDoc('todo-1', {
        updatedAt: '2026-11-05T10:05:00.000Z',
      })
    );
    await assertFails(
      setDoc(
        ownerDoc('todos', 'todo-1'),
        todoDoc('todo-1', {
          updatedAt: '2026-11-05T10:00:00.000Z',
        })
      )
    );
    await assertSucceeds(
      setDoc(
        ownerDoc('todos', 'todo-1'),
        todoDoc('todo-1', {
          updatedAt: '2026-11-05T10:06:00.000Z',
        })
      )
    );
  });

  test('Pomodoro sessions sync like todos', async () => {
    const session = {
      id: 'pomodoro-1',
      timestamp: '2026-11-05T10:00:00.000Z',
      duration: 0,
      data: { running: true, kind: 'pomodoro', mode: 'focus', targetDuration: 1500 },
    };
    await assertSucceeds(
      setDoc(ownerDoc('pomodoroSessions', 'pomodoro-1'), todoDoc('pomodoro-1', { item: session }))
    );
  });

  test('own calendar entries (a holiday, a day trip) sync like todos', async () => {
    const trip = {
      id: 'life-1',
      title: 'Lake Garda',
      kind: 'holiday',
      from: '2027-08-03',
      to: '2027-08-14',
      photoId: '',
      notes: '',
      createdAt: '2026-12-27T10:00:00.000Z',
      updatedAt: '2026-12-27T10:00:00.000Z',
    };
    await assertSucceeds(
      setDoc(ownerDoc('lifeEvents', 'life-1'), todoDoc('life-1', { item: trip }))
    );
    // Still only the owner's own, and still only known collections.
    const stranger = env
      .authenticatedContext('stranger-uid', { email: 'someone@example.com' })
      .firestore();
    await assertFails(
      setDoc(
        doc(stranger, 'users', OWNER_UID, 'lifeEvents', 'life-1'),
        todoDoc('life-1', { item: trip })
      )
    );
    await assertFails(setDoc(ownerDoc('diary', 'life-1'), todoDoc('life-1', { item: trip })));
  });

  test('the owner can delete documents', async () => {
    await seed(['users', OWNER_UID, 'todos', 'todo-1'], todoDoc());
    await assertSucceeds(deleteDoc(ownerDoc('todos', 'todo-1')));
  });
});

describe('the Mac wins', () => {
  const macTodo = (title, updatedAt) =>
    todoDoc('todo-1', { item: { id: 'todo-1', title }, updatedAt, mac: true });
  const phoneTodo = (title, updatedAt, base) =>
    todoDoc('todo-1', { item: { id: 'todo-1', title }, updatedAt, base });

  beforeEach(async () => {
    await seed(
      ['users', OWNER_UID, 'todos', 'todo-1'],
      macTodo('from the Mac', '2026-11-10T10:00:00.000Z')
    );
  });

  test('another device may change the version it saw', async () => {
    await assertSucceeds(
      setDoc(
        ownerDoc('todos', 'todo-1'),
        phoneTodo('phone', '2026-11-10T10:05:00.000Z', '2026-11-10T10:00:00.000Z')
      )
    );
  });

  test('but not an older copy', async () => {
    await assertFails(
      setDoc(
        ownerDoc('todos', 'todo-1'),
        phoneTodo('stale', '2026-11-10T10:05:00.000Z', '2026-11-10T09:00:00.000Z')
      )
    );
  });

  test('the Mac always may', async () => {
    await assertSucceeds(
      setDoc(ownerDoc('todos', 'todo-1'), macTodo('Mac again', '2026-11-10T10:06:00.000Z'))
    );
  });

  test('an app from before this rule still saves by time', async () => {
    await assertSucceeds(
      setDoc(
        ownerDoc('todos', 'todo-1'),
        todoDoc('todo-1', { updatedAt: '2026-11-10T10:07:00.000Z' })
      )
    );
  });

  test('state documents too', async () => {
    const state = (todoIds, updatedAt, extra) => ({
      value: { date: '2026-11-10', todoIds },
      updatedAt,
      device: 'x',
      ...extra,
    });
    await seed(
      ['users', OWNER_UID, 'state', 'todoDayPlan'],
      state(['a'], '2026-11-10T10:00:00.000Z', { mac: true })
    );
    await assertFails(
      setDoc(
        ownerDoc('state', 'todoDayPlan'),
        state([], '2026-11-10T10:05:00.000Z', { base: '2026-11-10T09:00:00.000Z' })
      )
    );
    await assertSucceeds(
      setDoc(
        ownerDoc('state', 'todoDayPlan'),
        state(['a', 'b'], '2026-11-10T10:05:00.000Z', { base: '2026-11-10T10:00:00.000Z' })
      )
    );
  });

  test('mac must be true, base a short text', async () => {
    await assertFails(
      setDoc(
        ownerDoc('todos', 'todo-1'),
        todoDoc('todo-1', { updatedAt: '2026-11-10T10:08:00.000Z', mac: false })
      )
    );
    await assertFails(
      setDoc(
        ownerDoc('todos', 'todo-1'),
        todoDoc('todo-1', { updatedAt: '2026-11-10T10:08:00.000Z', base: 5 })
      )
    );
  });
});

describe('time sums never carry window titles or URLs', () => {
  const day = (overrides = {}) => ({
    version: 2,
    date: '2026-11-05',
    hosts: 2,
    ...sums,
    ...overrides,
  });
  const hour = {
    activeDuration: 3000,
    workDuration: 2800,
    notWorkDuration: 200,
    categoryDurations: [],
  };

  test('a day with only sums is accepted, today also per hour', async () => {
    await assertSucceeds(setDoc(ownerDoc('days', '2026-11-05'), day()));
    await assertSucceeds(
      setDoc(
        ownerDoc('days', '2026-11-05'),
        day({ hours: [hour, hour], recordingStart: '2026-06-03' })
      )
    );
    await assertFails(
      setDoc(ownerDoc('days', '2026-11-05'), day({ recordingStart: 'since my first window' }))
    );
  });

  test('a day with a title, url or app is refused', async () => {
    for (const field of ['title', 'url', 'app', 'events']) {
      await assertFails(setDoc(ownerDoc('days', '2026-11-05'), day({ [field]: 'x' })));
    }
  });

  test('a day must say its version and devices, and has at most 25 hours', async () => {
    const { version, ...noVersion } = day();
    const { hosts, ...noHosts } = day();
    await assertFails(setDoc(ownerDoc('days', '2026-11-05'), noVersion));
    await assertFails(setDoc(ownerDoc('days', '2026-11-05'), noHosts));
    await assertFails(setDoc(ownerDoc('days', '2026-11-05'), day({ hours: Array(26).fill(hour) })));
  });

  test('the day field must match the document', async () => {
    await assertFails(setDoc(ownerDoc('days', '2026-11-05'), day({ date: '2026-11-04' })));
  });

  test('weekly sums keep the shape the Hours page stores', async () => {
    const week = {
      version: 1,
      weekStart: '2026-11-02',
      contextKey: 'abc123',
      keptAfterContextChange: true,
      ...sums,
    };
    await assertSucceeds(setDoc(ownerDoc('weeks', '2026-11-02'), week));
    await assertFails(setDoc(ownerDoc('weeks', '2026-11-02'), { ...week, title: 'Inbox' }));
  });
});

describe('state and photos', () => {
  test('known state documents are accepted, others refused', async () => {
    const state = { value: { date: '2026-11-05', todoIds: [] }, updatedAt: 'now', device: 'mac' };
    await assertSucceeds(setDoc(ownerDoc('state', 'todoDayPlan'), state));
    await assertFails(setDoc(ownerDoc('state', 'everything'), state));
  });

  test('months of the imported calendars keep their shape, and are only the owner’s', async () => {
    const month = {
      calendars: [],
      entries: [{ title: 'Concert', start: '2027-01-05' }],
      device: 'mac',
    };
    await assertSucceeds(setDoc(ownerDoc('calendarMonths', '2027-01'), month));
    await assertSucceeds(
      setDoc(ownerDoc('calendarMonths', 'calendars'), { ...month, entries: [] })
    );
    await assertFails(setDoc(ownerDoc('calendarMonths', 'anything'), month));
    await assertFails(setDoc(ownerDoc('calendarMonths', '2027-02'), { ...month, more: true }));
    await assertFails(setDoc(ownerDoc('calendarMonths', '2027-02'), { ...month, entries: 'x' }));
    const stranger = env
      .authenticatedContext('stranger-uid', { email: 'someone@example.com' })
      .firestore();
    await assertFails(getDoc(doc(stranger, 'users', OWNER_UID, 'calendarMonths', '2027-01')));
  });

  test('photos must be small WebP or JPEG images', async () => {
    const photo = {
      data: 'UklGRg==',
      mimeType: 'image/webp',
      width: 1280,
      height: 853,
      updatedAt: '2026-11-05T10:00:00.000Z',
      device: 'mac',
    };
    await assertSucceeds(setDoc(ownerDoc('visionImages', 'img-1'), photo));
    await assertFails(
      setDoc(ownerDoc('visionImages', 'img-2'), { ...photo, mimeType: 'text/html' })
    );
    await assertFails(
      setDoc(ownerDoc('visionImages', 'img-3'), { ...photo, data: 'x'.repeat(900001) })
    );
  });
});
