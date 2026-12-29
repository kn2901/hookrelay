const STYLES = {
  SUCCESS: 'bg-emerald-500/10 text-emerald-700 ring-emerald-600/20',
  ACTIVE: 'bg-emerald-500/10 text-emerald-700 ring-emerald-600/20',
  OK: 'bg-emerald-500/10 text-emerald-700 ring-emerald-600/20',
  PENDING: 'bg-sky-500/10 text-sky-700 ring-sky-600/20',
  IN_PROGRESS: 'bg-indigo-500/10 text-indigo-700 ring-indigo-600/20',
  RETRYING: 'bg-amber-500/10 text-amber-700 ring-amber-600/25',
  SLOW: 'bg-amber-500/10 text-amber-700 ring-amber-600/25',
  DEAD: 'bg-rose-500/10 text-rose-700 ring-rose-600/20',
  FAIL: 'bg-rose-500/10 text-rose-700 ring-rose-600/20',
  DISABLED: 'bg-slate-500/10 text-slate-600 ring-slate-500/20',
};

const DOTS = {
  SUCCESS: 'bg-emerald-500',
  ACTIVE: 'bg-emerald-500',
  OK: 'bg-emerald-500',
  PENDING: 'bg-sky-500',
  IN_PROGRESS: 'bg-indigo-500 animate-pulse',
  RETRYING: 'bg-amber-500 animate-pulse',
  SLOW: 'bg-amber-500',
  DEAD: 'bg-rose-500',
  FAIL: 'bg-rose-500',
  DISABLED: 'bg-slate-400',
};

export function StatusBadge({ status, size = 'sm' }) {
  const style = STYLES[status] || 'bg-slate-100 text-slate-700 ring-slate-500/20';
  const dot = DOTS[status] || 'bg-slate-400';
  const padding = size === 'xs' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-0.5 text-xs';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-medium ring-1 ring-inset tracking-tight ${padding} ${style}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
      {status}
    </span>
  );
}
