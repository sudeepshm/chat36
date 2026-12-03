import { useEffect, useState, useCallback } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  collection,
  collectionGroup,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  getDocs,
  limit,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { httpsCallable } from 'firebase/functions';
import {
  auth,
  db,
  storage,
  functions,
  DEFAULT_GROUP_ID,
  ensureAnonymousUser,
  ensureDefaultGroup,
} from '../lib/firebase';
import { stripImageMetadata } from '../lib/imageUtils';

const JOINED_GROUPS_KEY = 'chat36_joined_groups';

function loadJoinedGroups() {
  try {
    const raw = localStorage.getItem(JOINED_GROUPS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.from(new Set([DEFAULT_GROUP_ID, ...(Array.isArray(parsed) ? parsed : [])]));
  } catch {
    return [DEFAULT_GROUP_ID];
  }
}

export function useChat36() {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [groups, setGroups] = useState([]);
  const [activeGroupId, setActiveGroupId] = useState(DEFAULT_GROUP_ID);
  const [joinedGroupIds, setJoinedGroupIds] = useState(loadJoinedGroups);
  const [messages, setMessages] = useState([]);
  const [ownedMessageIds, setOwnedMessageIds] = useState(() => new Set());
  const [ballotsByPollId, setBallotsByPollId] = useState({});
  const [hiddenPollIds, setHiddenPollIds] = useState(() => new Set());
  const [notifications, setNotifications] = useState([]);
  const [pushPermission, setPushPermission] = useState(() =>
    typeof window !== 'undefined' && 'Notification' in window ? window.Notification.permission : 'unsupported'
  );
  const [error, setError] = useState(null);

  // 1. Background anonymous auth + seed 36-class
  useEffect(() => {
    let mounted = true;
    const unsub = onAuthStateChanged(auth, async (u) => {
      if (!mounted) return;
      if (u) {
        setUser(u);
        await ensureDefaultGroup();
        if (mounted) setAuthReady(true);
      } else {
        try {
          await ensureAnonymousUser();
        } catch (err) {
          if (mounted) {
            setError(err.message || 'Failed to sign in anonymously.');
            setAuthReady(true);
          }
        }
      }
    });
    return () => {
      mounted = false;
      unsub();
    };
  }, []);

  // 2. Listen to all public groups
  useEffect(() => {
    if (!user) return;
    const q = query(collection(db, 'groups'), orderBy('createdAt', 'asc'));
    return onSnapshot(q, (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      list.sort((a, b) => {
        if (a.id === DEFAULT_GROUP_ID) return -1;
        if (b.id === DEFAULT_GROUP_ID) return 1;
        return 0;
      });
      setGroups(list);
    });
  }, [user]);

  // 3. Listen to active group's messages
  useEffect(() => {
    if (!user || !activeGroupId) return;
    setMessages([]);
    const q = query(
      collection(db, 'groups', activeGroupId, 'messages'),
      orderBy('createdAt', 'asc')
    );
    return onSnapshot(q, (snap) => {
      setMessages(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
  }, [user, activeGroupId]);

  // 4. Listen to private ownedMessages (persists "You" label across refreshes)
  useEffect(() => {
    if (!user) return;
    const q = collection(db, 'users', user.uid, 'ownedMessages');
    return onSnapshot(q, (snap) => {
      setOwnedMessageIds(new Set(snap.docs.map((d) => d.id)));
    });
  }, [user]);

  // 5. Listen to private ballots (persists visitor's own poll selections)
  useEffect(() => {
    if (!user) return;
    const q = collection(db, 'users', user.uid, 'ballots');
    return onSnapshot(q, (snap) => {
      const map = {};
      snap.docs.forEach((d) => {
        map[d.id] = d.data().selectedOptionIds || [];
      });
      setBallotsByPollId(map);
    });
  }, [user]);

  // 6. Listen to private hiddenPolls ("Delete for me")
  useEffect(() => {
    if (!user) return;
    const q = collection(db, 'users', user.uid, 'hiddenPolls');
    return onSnapshot(q, (snap) => {
      setHiddenPollIds(new Set(snap.docs.map((d) => d.id)));
    });
  }, [user]);

  // 7. Listen to creator notifications (first other visitor vote)
  useEffect(() => {
    if (!user) return;
    const q = query(
      collection(db, 'users', user.uid, 'notifications'),
      orderBy('createdAt', 'desc')
    );
    return onSnapshot(q, (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      setNotifications(list);

      snap.docChanges().forEach((change) => {
        if (change.type === 'added') {
          const data = change.doc.data();
          if (
            !data.read &&
            typeof window !== 'undefined' &&
            'Notification' in window &&
            window.Notification.permission === 'granted'
          ) {
            try {
              new window.Notification('Chat36 Poll Activity', {
                body: `Someone voted on "${data.question}"`,
              });
            } catch {
              // Ignore browser notification errors in headless/unsupported contexts
            }
          }
        }
      });
    });
  }, [user]);

  const joinAndSelectGroup = useCallback((groupId) => {
    setJoinedGroupIds((prev) => {
      const next = Array.from(new Set([DEFAULT_GROUP_ID, ...prev, groupId]));
      try {
        localStorage.setItem(JOINED_GROUPS_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
    setActiveGroupId(groupId);
  }, []);

  const createGroup = useCallback(
    async (name, description = '') => {
      const trimmed = name.trim();
      if (!trimmed || trimmed.length > 60) {
        throw new Error('Group name must be 1 to 60 characters.');
      }
      const slugBase = trimmed
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 32) || 'group';
      const groupId = `${slugBase}-${crypto.randomUUID().slice(0, 6)}`;
      await setDoc(doc(db, 'groups', groupId), {
        name: trimmed,
        description: description.trim().slice(0, 140),
        isDefault: false,
        createdAt: serverTimestamp(),
      });
      joinAndSelectGroup(groupId);
      return groupId;
    },
    [joinAndSelectGroup]
  );

  const sendTextMessage = useCallback(
    async (text, clientMutationId = crypto.randomUUID()) => {
      if (!user) throw new Error('Not signed in yet.');
      const trimmed = text.trim();
      if (!trimmed) {
        throw new Error('Message cannot be blank.');
      }
      const msgRef = doc(db, 'groups', activeGroupId, 'messages', clientMutationId);
      const ownedRef = doc(db, 'users', user.uid, 'ownedMessages', clientMutationId);
      const batch = writeBatch(db);
      batch.set(msgRef, {
        type: 'text',
        groupId: activeGroupId,
        text: trimmed,
        createdAt: serverTimestamp(),
      });
      batch.set(ownedRef, {
        groupId: activeGroupId,
        messageId: clientMutationId,
        type: 'text',
        createdAt: serverTimestamp(),
      });
      try {
        await batch.commit();
      } catch (err) {
        // If retry hit already-exists on immutable create, treat as idempotent success
        if (err?.code === 'already-exists' || err?.code === 'permission-denied') {
          throw err;
        }
        throw err;
      }
    },
    [user, activeGroupId]
  );

  const sendImageMessage = useCallback(
    async (file, caption = '', clientMutationId = crypto.randomUUID()) => {
      if (!user) throw new Error('Not signed in yet.');
      const { blob, storagePath, contentType } = await stripImageMetadata(file);
      const storageRef = ref(storage, storagePath);
      await uploadBytes(storageRef, blob, { contentType });
      const imageUrl = await getDownloadURL(storageRef);

      const msgRef = doc(db, 'groups', activeGroupId, 'messages', clientMutationId);
      const ownedRef = doc(db, 'users', user.uid, 'ownedMessages', clientMutationId);
      const batch = writeBatch(db);
      batch.set(msgRef, {
        type: 'image',
        groupId: activeGroupId,
        imageUrl,
        storagePath,
        caption: caption.trim().slice(0, 500),
        createdAt: serverTimestamp(),
      });
      batch.set(ownedRef, {
        groupId: activeGroupId,
        messageId: clientMutationId,
        type: 'image',
        createdAt: serverTimestamp(),
      });
      await batch.commit();
    },
    [user, activeGroupId]
  );

  const createPoll = useCallback(
    async ({ question, options, allowMultiple, closesAt, clientMutationId }) => {
      const fn = httpsCallable(functions, 'createPoll');
      const res = await fn({
        groupId: activeGroupId,
        question,
        options,
        allowMultiple,
        closesAt: closesAt || null,
        clientMutationId,
      });
      return res.data;
    },
    [activeGroupId]
  );

  const castVote = useCallback(
    async (groupId, pollId, optionId, mutationId = crypto.randomUUID()) => {
      const fn = httpsCallable(functions, 'castVote');
      const res = await fn({ groupId, pollId, optionId, mutationId });
      return res.data;
    },
    []
  );

  const editPollQuestion = useCallback(async (groupId, pollId, question) => {
    const fn = httpsCallable(functions, 'editPollQuestion');
    const res = await fn({ groupId, pollId, question });
    return res.data;
  }, []);

  const deletePollForEveryone = useCallback(async (groupId, pollId) => {
    const fn = httpsCallable(functions, 'deletePollForEveryone');
    const res = await fn({ groupId, pollId });
    return res.data;
  }, []);

  const deletePollForMe = useCallback(
    async (pollId) => {
      if (!user) return;
      await setDoc(doc(db, 'users', user.uid, 'hiddenPolls', pollId), {
        pollId,
        hiddenAt: serverTimestamp(),
      });
    },
    [user]
  );

  const markNotificationRead = useCallback(
    async (notificationId) => {
      if (!user) return;
      await updateDoc(doc(db, 'users', user.uid, 'notifications', notificationId), {
        read: true,
      });
    },
    [user]
  );

  const requestBrowserPushPermission = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'unsupported';
    }
    const result = await window.Notification.requestPermission();
    setPushPermission(result);
    return result;
  }, []);

  const searchPolls = useCallback(async (searchText = '') => {
    const q = query(
      collectionGroup(db, 'messages'),
      where('type', '==', 'poll'),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    const term = searchText.trim().toLowerCase();
    return snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((m) => !m.deletedForAll)
      .filter((m) => !term || m.poll?.question?.toLowerCase().includes(term));
  }, []);

  return {
    user,
    authReady,
    groups,
    activeGroupId,
    joinedGroupIds,
    messages,
    ownedMessageIds,
    ballotsByPollId,
    hiddenPollIds,
    notifications,
    pushPermission,
    error,
    setError,
    joinAndSelectGroup,
    createGroup,
    sendTextMessage,
    sendImageMessage,
    createPoll,
    castVote,
    editPollQuestion,
    deletePollForEveryone,
    deletePollForMe,
    markNotificationRead,
    requestBrowserPushPermission,
    searchPolls,
  };
}
