const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore, FieldValue, Timestamp } = require('firebase-admin/firestore');

initializeApp();
const db = getFirestore();

const EDIT_WINDOW_MS = 15 * 60 * 1000;

exports.createPoll = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Anonymous sign-in is required.');
  }
  const uid = request.auth.uid;
  const { groupId, question, options, allowMultiple = true, closesAt = null, clientMutationId } = request.data || {};

  if (typeof groupId !== 'string' || !groupId.trim()) {
    throw new HttpsError('invalid-argument', 'A valid groupId is required.');
  }

  const trimmedQuestion = typeof question === 'string' ? question.trim() : '';
  if (!trimmedQuestion || trimmedQuestion.length > 255) {
    throw new HttpsError('invalid-argument', 'Question must be 1 to 255 characters.');
  }

  if (!Array.isArray(options) || options.length < 2 || options.length > 12) {
    throw new HttpsError('invalid-argument', 'Polls must have between 2 and 12 options.');
  }

  const cleanOptions = options.map((opt, idx) => {
    const text = typeof opt === 'string' ? opt.trim() : '';
    if (!text || text.length > 100) {
      throw new HttpsError('invalid-argument', `Option ${idx + 1} must be 1 to 100 non-blank characters.`);
    }
    return {
      id: `opt_${idx}`,
      text,
    };
  });

  let closesAtTimestamp = null;
  if (closesAt !== null && closesAt !== undefined && closesAt !== '') {
    const ms = typeof closesAt === 'number' ? closesAt : Date.parse(closesAt);
    if (Number.isNaN(ms) || ms <= Date.now()) {
      throw new HttpsError('invalid-argument', 'Closing time must be a valid future date and time.');
    }
    closesAtTimestamp = Timestamp.fromMillis(ms);
  }

  const pollId =
    typeof clientMutationId === 'string' && /^[a-zA-Z0-9_-]{8,64}$/.test(clientMutationId)
      ? clientMutationId
      : db.collection('pollSecrets').doc().id;

  const groupRef = db.collection('groups').doc(groupId);
  const messageRef = groupRef.collection('messages').doc(pollId);
  const secretRef = db.collection('pollSecrets').doc(pollId);
  const ownedRef = db.collection('users').doc(uid).collection('ownedMessages').doc(pollId);

  const counts = {};
  for (const opt of cleanOptions) {
    counts[opt.id] = 0;
  }

  const result = await db.runTransaction(async (tx) => {
    const groupSnap = await tx.get(groupRef);
    if (!groupSnap.exists) {
      throw new HttpsError('not-found', 'Group not found.');
    }

    const existingSecret = await tx.get(secretRef);
    if (existingSecret.exists) {
      if (existingSecret.data().creatorUid === uid) {
        return { pollId, duplicate: true };
      }
      throw new HttpsError('already-exists', 'Poll ID already exists.');
    }

    const now = FieldValue.serverTimestamp();

    tx.set(messageRef, {
      type: 'poll',
      groupId,
      createdAt: now,
      deletedForAll: false,
      poll: {
        question: trimmedQuestion,
        options: cleanOptions,
        allowMultiple: Boolean(allowMultiple),
        closesAt: closesAtTimestamp,
        counts,
        totalVoters: 0,
        totalSelections: 0,
        editedAt: null,
      },
    });

    tx.set(secretRef, {
      creatorUid: uid,
      groupId,
      createdAt: now,
      firstOtherVoteNotified: false,
    });

    tx.set(ownedRef, {
      groupId,
      messageId: pollId,
      type: 'poll',
      createdAt: now,
    });

    return { pollId, duplicate: false };
  });

  return result;
});

exports.castVote = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Anonymous sign-in is required.');
  }
  const uid = request.auth.uid;
  const { groupId, pollId, optionId, mutationId } = request.data || {};

  if (typeof groupId !== 'string' || typeof pollId !== 'string' || typeof optionId !== 'string') {
    throw new HttpsError('invalid-argument', 'groupId, pollId, and optionId are required.');
  }

  const messageRef = db.collection('groups').doc(groupId).collection('messages').doc(pollId);
  const ballotRef = db.collection('users').doc(uid).collection('ballots').doc(pollId);
  const secretRef = db.collection('pollSecrets').doc(pollId);
  const mutationRef =
    typeof mutationId === 'string' && /^[a-zA-Z0-9_-]{8,64}$/.test(mutationId)
      ? db.collection('voteMutations').doc(`${uid}_${mutationId}`)
      : null;

  return db.runTransaction(async (tx) => {
    if (mutationRef) {
      const mutSnap = await tx.get(mutationRef);
      if (mutSnap.exists) {
        return { ...mutSnap.data().result, alreadyProcessed: true };
      }
    }

    const [msgSnap, ballotSnap, secretSnap] = await Promise.all([
      tx.get(messageRef),
      tx.get(ballotRef),
      tx.get(secretRef),
    ]);

    if (!msgSnap.exists) {
      throw new HttpsError('not-found', 'Poll not found.');
    }

    const msgData = msgSnap.data();
    if (msgData.type !== 'poll' || msgData.deletedForAll) {
      throw new HttpsError('failed-precondition', 'This poll is no longer active.');
    }

    const poll = msgData.poll;
    if (poll.closesAt && Date.now() >= poll.closesAt.toMillis()) {
      throw new HttpsError('failed-precondition', 'This poll is closed.');
    }

    const validOptionIds = new Set((poll.options || []).map((o) => o.id));
    if (!validOptionIds.has(optionId)) {
      throw new HttpsError('invalid-argument', 'Invalid poll option ID.');
    }

    const prevSelected = ballotSnap.exists ? ballotSnap.data().selectedOptionIds || [] : [];
    let nextSelected;

    if (poll.allowMultiple) {
      if (prevSelected.includes(optionId)) {
        nextSelected = prevSelected.filter((id) => id !== optionId);
      } else {
        nextSelected = [...prevSelected, optionId];
      }
    } else {
      if (prevSelected.includes(optionId)) {
        nextSelected = [];
      } else {
        nextSelected = [optionId];
      }
    }

    const newCounts = { ...(poll.counts || {}) };
    for (const id of prevSelected) {
      if (!nextSelected.includes(id)) {
        newCounts[id] = Math.max(0, (newCounts[id] || 0) - 1);
      }
    }
    for (const id of nextSelected) {
      if (!prevSelected.includes(id)) {
        newCounts[id] = (newCounts[id] || 0) + 1;
      }
    }

    const wasVoter = prevSelected.length > 0;
    const isVoter = nextSelected.length > 0;
    const totalVotersDelta = (isVoter ? 1 : 0) - (wasVoter ? 1 : 0);
    const totalSelectionsDelta = nextSelected.length - prevSelected.length;

    const newTotalVoters = Math.max(0, (poll.totalVoters || 0) + totalVotersDelta);
    const newTotalSelections = Math.max(0, (poll.totalSelections || 0) + totalSelectionsDelta);

    tx.update(messageRef, {
      'poll.counts': newCounts,
      'poll.totalVoters': newTotalVoters,
      'poll.totalSelections': newTotalSelections,
    });

    tx.set(ballotRef, {
      pollId,
      groupId,
      selectedOptionIds: nextSelected,
      updatedAt: FieldValue.serverTimestamp(),
    });

    if (
      isVoter &&
      secretSnap.exists &&
      secretSnap.data().creatorUid !== uid &&
      !secretSnap.data().firstOtherVoteNotified
    ) {
      const creatorUid = secretSnap.data().creatorUid;
      tx.update(secretRef, { firstOtherVoteNotified: true });
      const notifRef = db.collection('users').doc(creatorUid).collection('notifications').doc(pollId);
      tx.set(notifRef, {
        type: 'first_poll_vote',
        pollId,
        groupId,
        question: poll.question,
        read: false,
        createdAt: FieldValue.serverTimestamp(),
      });
    }

    const resultPayload = {
      selectedOptionIds: nextSelected,
      counts: newCounts,
      totalVoters: newTotalVoters,
      totalSelections: newTotalSelections,
    };

    if (mutationRef) {
      tx.set(mutationRef, {
        createdAt: FieldValue.serverTimestamp(),
        result: resultPayload,
      });
    }

    return resultPayload;
  });
});

exports.editPollQuestion = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Anonymous sign-in is required.');
  }
  const uid = request.auth.uid;
  const { groupId, pollId, question } = request.data || {};

  const trimmedQuestion = typeof question === 'string' ? question.trim() : '';
  if (!trimmedQuestion || trimmedQuestion.length > 255) {
    throw new HttpsError('invalid-argument', 'Question must be 1 to 255 characters.');
  }

  const messageRef = db.collection('groups').doc(groupId).collection('messages').doc(pollId);
  const secretRef = db.collection('pollSecrets').doc(pollId);

  return db.runTransaction(async (tx) => {
    const [msgSnap, secretSnap] = await Promise.all([tx.get(messageRef), tx.get(secretRef)]);

    if (!msgSnap.exists || !secretSnap.exists) {
      throw new HttpsError('not-found', 'Poll not found.');
    }

    const secret = secretSnap.data();
    if (secret.creatorUid !== uid) {
      throw new HttpsError('permission-denied', 'Only the poll creator can edit this question.');
    }

    if (msgSnap.data().deletedForAll) {
      throw new HttpsError('failed-precondition', 'Cannot edit a deleted poll.');
    }

    const createdMs = secret.createdAt ? secret.createdAt.toMillis() : 0;
    if (Date.now() - createdMs > EDIT_WINDOW_MS) {
      throw new HttpsError('failed-precondition', 'The 15-minute edit window has expired.');
    }

    tx.update(messageRef, {
      'poll.question': trimmedQuestion,
      'poll.editedAt': FieldValue.serverTimestamp(),
    });

    return { ok: true, question: trimmedQuestion };
  });
});

exports.deletePollForEveryone = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Anonymous sign-in is required.');
  }
  const uid = request.auth.uid;
  const { groupId, pollId } = request.data || {};

  const messageRef = db.collection('groups').doc(groupId).collection('messages').doc(pollId);
  const secretRef = db.collection('pollSecrets').doc(pollId);

  return db.runTransaction(async (tx) => {
    const [msgSnap, secretSnap] = await Promise.all([tx.get(messageRef), tx.get(secretRef)]);

    if (!msgSnap.exists || !secretSnap.exists) {
      throw new HttpsError('not-found', 'Poll not found.');
    }

    if (secretSnap.data().creatorUid !== uid) {
      throw new HttpsError('permission-denied', 'Only the poll creator can delete this poll for everyone.');
    }

    tx.update(messageRef, {
      deletedForAll: true,
      deletedAt: FieldValue.serverTimestamp(),
    });

    return { ok: true };
  });
});
