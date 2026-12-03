import fs from 'node:fs';
import { describe, it, beforeAll, afterAll, beforeEach } from 'vitest';
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, Timestamp } from 'firebase/firestore';
import { ref, uploadBytes } from 'firebase/storage';

let testEnv;

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: 'chat36-demo',
    firestore: {
      host: '127.0.0.1',
      port: 8080,
      rules: fs.readFileSync('firestore.rules', 'utf8'),
    },
    storage: {
      host: '127.0.0.1',
      port: 9199,
      rules: fs.readFileSync('storage.rules', 'utf8'),
    },
  });
});

afterAll(async () => {
  await testEnv?.cleanup();
});

beforeEach(async () => {
  await testEnv.clearFirestore();
});

describe('Chat36 Backend Security & Privacy Rules', () => {
  it('prevents reading another visitor’s private ballot or ownedMessages', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'users', 'visitorA', 'ballots', 'poll-1'), {
        selectedOptionIds: ['opt_0'],
      });
      await setDoc(doc(db, 'users', 'visitorA', 'ownedMessages', 'msg-1'), {
        groupId: '36-class',
      });
    });

    const visitorB = testEnv.authenticatedContext('visitorB').firestore();
    await assertFails(getDoc(doc(visitorB, 'users', 'visitorA', 'ballots', 'poll-1')));
    await assertFails(getDoc(doc(visitorB, 'users', 'visitorA', 'ownedMessages', 'msg-1')));

    const visitorA = testEnv.authenticatedContext('visitorA').firestore();
    await assertSucceeds(getDoc(doc(visitorA, 'users', 'visitorA', 'ballots', 'poll-1')));
  });

  it('prevents direct client writes to ballots, pollSecrets, or vote totals', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'groups', '36-class', 'messages', 'poll-1'), {
        type: 'poll',
        groupId: '36-class',
        createdAt: Timestamp.now(),
        poll: {
          question: 'Best cloud service?',
          options: [{ id: 'opt_0', text: 'Firestore' }, { id: 'opt_1', text: 'Storage' }],
          allowMultiple: true,
          counts: { opt_0: 0, opt_1: 0 },
          totalVoters: 0,
        },
      });
    });

    const visitorA = testEnv.authenticatedContext('visitorA').firestore();
    await assertFails(
      setDoc(doc(visitorA, 'users', 'visitorA', 'ballots', 'poll-1'), {
        selectedOptionIds: ['opt_0'],
      })
    );
    await assertFails(
      updateDoc(doc(visitorA, 'groups', '36-class', 'messages', 'poll-1'), {
        'poll.counts.opt_0': 999,
        'poll.totalVoters': 999,
      })
    );
    await assertFails(
      updateDoc(doc(visitorA, 'groups', '36-class', 'messages', 'poll-1'), {
        'poll.question': 'Tampered question',
      })
    );
    await assertFails(getDoc(doc(visitorA, 'pollSecrets', 'poll-1')));
  });

  it('rejects public messages containing account IDs', async () => {
    const visitorA = testEnv.authenticatedContext('visitorA').firestore();
    await assertFails(
      setDoc(doc(visitorA, 'groups', '36-class', 'messages', 'msg-bad'), {
        type: 'text',
        groupId: '36-class',
        text: 'Hello',
        uid: 'visitorA',
        createdAt: Timestamp.now(),
      })
    );
    await assertSucceeds(
      setDoc(doc(visitorA, 'groups', '36-class', 'messages', 'msg-good'), {
        type: 'text',
        groupId: '36-class',
        text: 'Hello, 36 Class',
        createdAt: Timestamp.now(),
      })
    );
  });

  it('enforces UUID-only storage paths, MIME types, and 5 MB limit', async () => {
    const storage = testEnv.authenticatedContext('visitorA').storage();
    const validBytes = new Uint8Array([1, 2, 3, 4]);

    // Reject path with account ID or original filename
    await assertFails(
      uploadBytes(ref(storage, 'images/visitorA-photo.png'), validBytes, {
        contentType: 'image/png',
      })
    );

    // Reject non-image MIME type
    await assertFails(
      uploadBytes(
        ref(storage, 'images/11111111-1111-4111-8111-111111111111.png'),
        validBytes,
        { contentType: 'text/plain' }
      )
    );

    // Reject > 5 MB
    const oversized = new Uint8Array(5 * 1024 * 1024 + 1);
    await assertFails(
      uploadBytes(
        ref(storage, 'images/11111111-1111-4111-8111-111111111111.png'),
        oversized,
        { contentType: 'image/png' }
      )
    );

    // Allow valid UUID PNG <= 5 MB
    await assertSucceeds(
      uploadBytes(
        ref(storage, 'images/11111111-1111-4111-8111-111111111111.png'),
        validBytes,
        { contentType: 'image/png' }
      )
    );
  });
});
