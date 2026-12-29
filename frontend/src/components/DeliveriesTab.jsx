import { useState } from 'react';
import {
  RefreshCw,
  Search,
  Activity,
  ChevronRight,
  Loader2,
  Pause,
  Play,
} from 'lucide-react';
import { api } from '../api/client';
import { StatusBadge } from './StatusBadge';
import { formatRelativeTime } from '../utils/format';

const STATUS_FILTERS = ['ALL', 'SUCCESS', 'RETRYING', 'PENDING', 'DEAD'];

export function DeliveriesTab({
  deliveries,
  autoRefresh,
  onToggleAutoRefresh,
  onRefresh,
  onSelectDelivery,
  onNotify,
}) {
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [replayingId, setReplayingId] = useState('');

  const filtered = deliveries.filter((d) => {
    if (statusFilter !== 'ALL' && d.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const matchType = (d.eventType || '').toLowerCase().includes(q);
      const matchUrl = (d.endpointUrl || '').toLowerCase().includes(q);
      const matchId = d.id.toLowerCase().includes(q);
      return matchType || matchUrl || matchId;
    }
    return true;
  });

  async function handleReplay(e, delivery) {
    e.stopPropagation();
    setReplayingId(delivery.id);
    try {
      await api.replayDelivery(delivery.id);
      onNotify('Delivery queued for replay');
      await onRefresh();
    } catch (err) {
      onNotify(err.message || 'Replay failed', 'error');
    } finally {
      setReplayingId('');
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Deliveries
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Inspect delivery statuses, attempt logs, latency, and replay failed events.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleAutoRefresh}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold ring-1 transition cursor-pointer ${
              autoRefresh
                ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                : 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-50'
            }`}
          >
            {autoRefresh ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {autoRefresh ? 'Live · 3s' : 'Paused'}
          </button>

          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50 transition cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {STATUS_FILTERS.map((st) => {
            const count =
              st === 'ALL'
                ? deliveries.length
                : deliveries.filter((d) => d.status === st).length;
            const active = statusFilter === st;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-white text-slate-600 ring-1 ring-slate-200/90 hover:bg-slate-50'
                }`}
              >
                {st}
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] font-mono ${
                    active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search event type, URL, or ID..."
            className="w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-4 focus:ring-indigo-500/10"
          />
        </div>
      </div>

      {/* Table */}
      <div className="rounded-2xl bg-white ring-1 ring-slate-200/80 shadow-2xs overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-14 text-center">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100">
              <Activity className="h-5 w-5 text-slate-400" />
            </div>
            <p className="mt-3 text-sm font-semibold text-slate-800">No matching deliveries</p>
            <p className="mt-1 text-xs text-slate-500">
              Adjust your filter or send a new event via the API.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4">Event</th>
                  <th className="py-3.5 px-4">Endpoint</th>
                  <th className="py-3.5 px-4">Attempts</th>
                  <th className="py-3.5 px-4">Next retry / Updated</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((d) => (
                  <tr
                    key={d.id}
                    onClick={() => onSelectDelivery(d)}
                    className="group hover:bg-slate-50/90 transition cursor-pointer"
                  >
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <StatusBadge status={d.status} size="xs" />
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                      {d.eventType || '—'}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-600 max-w-xs truncate">
                      {d.endpointUrl || d.endpointId}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-mono text-slate-700 whitespace-nowrap">
                      {d.attemptCount} / {d.maxAttempts}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-500 whitespace-nowrap">
                      {d.status === 'RETRYING' || d.status === 'PENDING'
                        ? `Retry ${formatRelativeTime(d.nextRetryAt)}`
                        : formatRelativeTime(d.updatedAt)}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        {d.status === 'DEAD' && (
                          <button
                            type="button"
                            disabled={replayingId === d.id}
                            onClick={(e) => handleReplay(e, d)}
                            className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 transition cursor-pointer"
                          >
                            {replayingId === d.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <RefreshCw className="h-3 w-3" />
                            )}
                            Replay
                          </button>
                        )}
                        <ChevronRight className="h-4 w-4 text-slate-300 group-hover:text-slate-500 transition" />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
