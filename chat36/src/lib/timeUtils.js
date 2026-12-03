export const EDIT_WINDOW_MS = 15 * 60 * 1000;

export function toMillis(ts) {
  if (!ts) return null;
  if (typeof ts.toMillis === 'function') return ts.toMillis();
  if (typeof ts === 'number') return ts;
  if (ts.seconds) return ts.seconds * 1000;
  return null;
}

export function formatTimestamp(ts) {
  const ms = toMillis(ts);
  if (!ms) return 'Sending…';
  return new Date(ms).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDateTime(ts) {
  const ms = toMillis(ts);
  if (!ms) return '';
  return new Date(ms).toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function isPollClosed(poll, nowMs = Date.now()) {
  if (!poll?.closesAt) return false;
  const closeMs = toMillis(poll.closesAt);
  return closeMs !== null && nowMs >= closeMs;
}

export function isWithinEditWindow(createdAt, nowMs = Date.now()) {
  const createdMs = toMillis(createdAt);
  if (!createdMs) return false;
  return nowMs - createdMs <= EDIT_WINDOW_MS;
}
