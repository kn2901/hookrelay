import { useEffect, useState } from 'react';
import {
  X,
  RefreshCw,
  Clock,
  CheckCircle2,
  XCircle,
  Loader2,
  AlertCircle,
  Copy,
  Check,
} from 'lucide-react';
import { api } from '../api/client';
import { StatusBadge } from './StatusBadge';
import { formatTimestamp, formatRelativeTime, prettyJson } from '../utils/format';

export function DeliveryDetailModal({ delivery, onClose, onReplayed, onNotify }) {
  const [attempts, setAttempts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [replaying, setReplaying] = useState(false);
  const [copiedId, setCopiedId] = useState(false);

  useEffect(() => {
    if (!delivery) return;
    function onKeyDown(e) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [delivery, onClose]);

  useEffect(() => {
    if (!delivery) return;
    let active = true;
    setLoading(true);
    setError('');

    api
      .getDeliveryAttempts(delivery.id)
      .then((data) => {
        if (active) setAttempts(data || []);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Failed to load attempts');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [delivery]);

  if (!delivery) return null;

  async function handleReplay() {
    setReplaying(true);
    try {
      const updated = await api.replayDelivery(delivery.id);
      onNotify('Delivery queued for replay');
      onReplayed(updated);
    } catch (err) {
      onNotify(err.message || 'Replay failed', 'error');
    } finally {
      setReplaying(false);
    }
  }

  async function copyDeliveryId() {
    try {
      await navigator.clipboard.writeText(delivery.id);
      setCopiedId(true);
      onNotify('Delivery ID copied');
      setTimeout(() => setCopiedId(false), 1800);
    } catch {
      onNotify('Copy failed', 'error');
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/45 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="animate-slide-in-right w-full max-w-xl bg-white h-full shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200/80 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <h3 className="font-mono text-base font-bold text-slate-900 truncate">
                {delivery.eventType || 'Delivery'}
              </h3>
              <StatusBadge status={delivery.status} size="xs" />
            </div>
            <p className="text-xs text-slate-500 font-mono truncate mt-0.5">
              {delivery.endpointUrl || delivery.endpointId}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Metadata Strip */}
        <div className="px-6 py-3.5 bg-slate-50/90 border-b border-slate-200/80 grid grid-cols-3 gap-4 text-xs">
          <div>
            <span className="text-slate-400 block">Attempts</span>
            <span className="font-mono font-semibold text-slate-900">
              {delivery.attemptCount} / {delivery.maxAttempts}
            </span>
          </div>
          <div>
            <span className="text-slate-400 block">Next retry</span>
            <span className="font-semibold text-slate-900">
              {delivery.status === 'RETRYING' || delivery.status === 'PENDING'
                ? formatRelativeTime(delivery.nextRetryAt)
                : '—'}
            </span>
          </div>
          <div>
            <span className="text-slate-400 block">Created</span>
            <span className="font-semibold text-slate-900">
              {formatTimestamp(delivery.createdAt)}
            </span>
          </div>
        </div>

        {/* Attempt Timeline */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Attempt timeline
            </h4>
            <button
              type="button"
              onClick={copyDeliveryId}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-mono text-slate-600 hover:bg-slate-200/80 transition cursor-pointer"
              title="Copy delivery ID"
            >
              <span className="truncate max-w-[160px]">{delivery.id}</span>
              {copiedId ? (
                <Check className="h-3 w-3 text-emerald-600 shrink-0" />
              ) : (
                <Copy className="h-3 w-3 shrink-0" />
              )}
            </button>
          </div>

          {loading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
              Loading attempt logs...
            </div>
          ) : error ? (
            <div className="flex items-start gap-2 rounded-xl bg-rose-50 p-3.5 text-sm text-rose-700 ring-1 ring-rose-200">
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          ) : attempts.length === 0 ? (
            <div className="rounded-2xl bg-slate-50 p-8 text-center text-sm text-slate-500 ring-1 ring-slate-200/70">
              No HTTP attempts recorded yet. Waiting for worker pickup...
            </div>
          ) : (
            <div className="relative pl-7 space-y-4 before:absolute before:left-[10px] before:top-3 before:bottom-3 before:w-px before:bg-slate-200">
              {attempts.map((a) => {
                const isOk = a.httpStatusCode >= 200 && a.httpStatusCode < 300;
                return (
                  <div key={a.id} className="relative">
                    {/* Timeline Node */}
                    <span
                      className={`absolute -left-7 top-3 flex h-[21px] w-[21px] items-center justify-center rounded-full bg-white ring-2 ${
                        isOk ? 'ring-emerald-500 text-emerald-600' : 'ring-rose-400 text-rose-500'
                      }`}
                    >
                      {isOk ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : (
                        <XCircle className="h-3.5 w-3.5" />
                      )}
                    </span>

                    <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900">
                            Attempt #{a.attemptNumber}
                          </span>
                          <span
                            className={`rounded-md px-2 py-0.5 font-mono text-xs font-semibold ${
                              isOk
                                ? 'bg-emerald-500/10 text-emerald-700'
                                : 'bg-rose-500/10 text-rose-700'
                            }`}
                          >
                            {a.httpStatusCode ? `HTTP ${a.httpStatusCode}` : 'Network Error'}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 text-xs text-slate-500">
                          <span className="inline-flex items-center gap-1 font-mono bg-slate-100 px-2 py-0.5 rounded-md text-slate-700">
                            <Clock className="h-3 w-3 text-slate-400" />
                            {a.latencyMs}ms
                          </span>
                          <span>{formatTimestamp(a.attemptedAt)}</span>
                        </div>
                      </div>

                      {a.errorMessage && (
                        <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-mono text-rose-700 ring-1 ring-rose-200/70 break-words">
                          {a.errorMessage}
                        </div>
                      )}

                      {a.responseBody && (
                        <div>
                          <span className="text-[11px] font-medium text-slate-400 block mb-1">
                            Response body
                          </span>
                          <pre className="rounded-xl bg-[#0B1120] p-3 text-xs font-mono text-slate-200 overflow-x-auto max-h-44">
                            {prettyJson(a.responseBody)}
                          </pre>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-200/80 bg-slate-50/80 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-200/70 transition cursor-pointer"
          >
            Close
          </button>

          {delivery.status === 'DEAD' && (
            <button
              type="button"
              disabled={replaying}
              onClick={handleReplay}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-indigo-500 disabled:opacity-60 transition cursor-pointer"
            >
              {replaying ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
              Replay delivery
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
