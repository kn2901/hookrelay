export function formatRelativeTime(isoString) {
  if (!isoString) return '—';
  const target = new Date(isoString).getTime();
  const diffSec = Math.round((target - Date.now()) / 1000);
  const absSec = Math.abs(diffSec);

  if (absSec < 5) return 'just now';
  if (absSec < 60) return diffSec < 0 ? `${absSec}s ago` : `in ${absSec}s`;

  const mins = Math.round(absSec / 60);
  if (mins < 60) return diffSec < 0 ? `${mins}m ago` : `in ${mins}m`;

  const hours = Math.round(mins / 60);
  if (hours < 24) return diffSec < 0 ? `${hours}h ago` : `in ${hours}h`;

  const days = Math.round(hours / 24);
  return diffSec < 0 ? `${days}d ago` : `in ${days}d`;
}

export function formatTimestamp(isoString) {
  if (!isoString) return '—';
  return new Date(isoString).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function maskSecret(secret) {
  if (!secret) return '';
  if (secret.length <= 14) return '••••••••';
  return `${secret.slice(0, 10)}••••••••••••${secret.slice(-4)}`;
}

export function prettyJson(raw) {
  if (!raw) return '';
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return JSON.stringify(parsed, null, 2);
  } catch {
    return String(raw);
  }
}
