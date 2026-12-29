import { useEffect, useState } from 'react';
import {
  Plus,
  Webhook,
  Eye,
  EyeOff,
  Copy,
  Check,
  RotateCw,
  Trash2,
  Pencil,
  RefreshCw,
  X,
  AlertCircle,
  Loader2,
  Power,
  Shield,
  Globe,
} from 'lucide-react';
import { api } from '../api/client';
import { StatusBadge } from './StatusBadge';
import { formatRelativeTime, maskSecret } from '../utils/format';

const SUGGESTED_EVENTS = [
  'payment.success',
  'payment.failed',
  'order.created',
  'order.shipped',
  'invoice.paid',
  'user.created',
];

export function EndpointsTab({ endpoints, deliveries, onRefresh, onNotify }) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEndpoint, setEditingEndpoint] = useState(null);
  const [revealedSecrets, setRevealedSecrets] = useState({});
  const [copiedId, setCopiedId] = useState('');
  const [busyId, setBusyId] = useState('');

  const [url, setUrl] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState('ACTIVE');
  const [eventTypes, setEventTypes] = useState(['payment.success']);
  const [customEvent, setCustomEvent] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!modalOpen) return;
    function onKeyDown(e) {
      if (e.key === 'Escape') setModalOpen(false);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen]);

  function openCreateModal() {
    setEditingEndpoint(null);
    setUrl('');
    setDescription('');
    setStatus('ACTIVE');
    setEventTypes(['payment.success']);
    setCustomEvent('');
    setFormError('');
    setModalOpen(true);
  }

  function openEditModal(ep) {
    setEditingEndpoint(ep);
    setUrl(ep.url);
    setDescription(ep.description || '');
    setStatus(ep.status);
    setEventTypes(ep.eventTypes || []);
    setCustomEvent('');
    setFormError('');
    setModalOpen(true);
  }

  function toggleEvent(ev) {
    setEventTypes((prev) =>
      prev.includes(ev) ? prev.filter((item) => item !== ev) : [...prev, ev]
    );
  }

  function addCustomEvent() {
    const clean = customEvent.trim();
    if (!clean) return;
    if (!eventTypes.includes(clean)) {
      setEventTypes((prev) => [...prev, clean]);
    }
    setCustomEvent('');
  }

  async function handleSave(e) {
    e.preventDefault();
    setFormError('');
    if (eventTypes.length === 0) {
      setFormError('Select or add at least one event type.');
      return;
    }

    setSaving(true);
    try {
      if (editingEndpoint) {
        await api.updateEndpoint(editingEndpoint.id, {
          url,
          description: description || null,
          status,
          eventTypes,
        });
        onNotify('Endpoint updated');
      } else {
        await api.createEndpoint({
          url,
          description: description || null,
          eventTypes,
        });
        onNotify('Webhook endpoint created');
      }
      setModalOpen(false);
      await onRefresh();
    } catch (err) {
      setFormError(err.message || 'Failed to save endpoint');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleStatus(ep) {
    setBusyId(ep.id);
    try {
      const nextStatus = ep.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE';
      await api.updateEndpoint(ep.id, {
        url: ep.url,
        description: ep.description,
        status: nextStatus,
        eventTypes: ep.eventTypes,
      });
      onNotify(`Endpoint ${nextStatus === 'ACTIVE' ? 'enabled' : 'disabled'}`);
      await onRefresh();
    } catch (err) {
      onNotify(err.message || 'Failed to update status', 'error');
    } finally {
      setBusyId('');
    }
  }

  async function handleRotateSecret(ep) {
    if (
      !window.confirm('Rotate signing secret? Existing verifiers will need the new whsec_ key.')
    ) {
      return;
    }
    setBusyId(ep.id);
    try {
      await api.rotateEndpointSecret(ep.id);
      setRevealedSecrets((prev) => ({ ...prev, [ep.id]: true }));
      onNotify('Signing secret rotated');
      await onRefresh();
    } catch (err) {
      onNotify(err.message || 'Failed to rotate secret', 'error');
    } finally {
      setBusyId('');
    }
  }

  async function handleBulkReplay(ep) {
    setBusyId(ep.id);
    try {
      const res = await api.replayDeadForEndpoint(ep.id);
      if (res.replayedCount === 0) {
        onNotify('No dead deliveries to replay for this endpoint');
      } else {
        onNotify(`Queued ${res.replayedCount} dead deliveries for replay`);
      }
      await onRefresh();
    } catch (err) {
      onNotify(err.message || 'Bulk replay failed', 'error');
    } finally {
      setBusyId('');
    }
  }

  async function handleDelete(ep) {
    if (!window.confirm(`Delete endpoint ${ep.url} and all its delivery history?`)) {
      return;
    }
    setBusyId(ep.id);
    try {
      await api.deleteEndpoint(ep.id);
      onNotify('Endpoint deleted');
      await onRefresh();
    } catch (err) {
      onNotify(err.message || 'Failed to delete endpoint', 'error');
    } finally {
      setBusyId('');
    }
  }

  async function copySecret(ep) {
    try {
      await navigator.clipboard.writeText(ep.secret);
      setCopiedId(ep.id);
      onNotify('Signing secret copied');
      setTimeout(() => setCopiedId(''), 1800);
    } catch {
      onNotify('Copy failed', 'error');
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Endpoints
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Register destination URLs, manage event subscriptions, and rotate signing secrets.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs shadow-indigo-600/20 hover:bg-indigo-500 transition cursor-pointer self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          Add endpoint
        </button>
      </div>

      {/* Empty State */}
      {endpoints.length === 0 ? (
        <div className="rounded-2xl bg-white p-14 text-center ring-1 ring-slate-200/80 shadow-2xs">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 ring-1 ring-indigo-600/15">
            <Webhook className="h-6 w-6 text-indigo-600" />
          </div>
          <h3 className="mt-4 font-display text-base font-bold text-slate-900">
            No webhook endpoints registered
          </h3>
          <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">
            Add your webhook destination URL to start receiving signed HTTP deliveries.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-indigo-500 transition cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Add your first endpoint
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {endpoints.map((ep) => {
            const epDeliveries = deliveries.filter((d) => d.endpointId === ep.id);
            const okCount = epDeliveries.filter((d) => d.status === 'SUCCESS').length;
            const deadCount = epDeliveries.filter((d) => d.status === 'DEAD').length;
            const isRevealed = Boolean(revealedSecrets[ep.id]);
            const isBusy = busyId === ep.id;

            return (
              <div
                key={ep.id}
                className="rounded-2xl bg-white p-5 ring-1 ring-slate-200/80 shadow-2xs hover:ring-slate-300/90 transition space-y-4"
              >
                <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div
                      className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ring-1 ${
                        ep.status === 'ACTIVE'
                          ? 'bg-indigo-50 text-indigo-600 ring-indigo-600/15'
                          : 'bg-slate-100 text-slate-400 ring-slate-200'
                      }`}
                    >
                      <Globe className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-semibold text-slate-900 break-all">
                          {ep.url}
                        </span>
                        <StatusBadge status={ep.status} size="xs" />
                      </div>
                      {ep.description && (
                        <p className="text-sm text-slate-500">{ep.description}</p>
                      )}
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 pt-0.5">
                        <span className="text-emerald-700 font-medium">{okCount} delivered</span>
                        <span>·</span>
                        <span className={deadCount > 0 ? 'text-rose-600 font-medium' : ''}>
                          {deadCount} dead
                        </span>
                        <span>·</span>
                        <span>Updated {formatRelativeTime(ep.updatedAt)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {deadCount > 0 && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleBulkReplay(ep)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-200 hover:bg-amber-100 transition cursor-pointer"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Replay {deadCount} dead
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleToggleStatus(ep)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50 transition cursor-pointer"
                    >
                      <Power className="h-3.5 w-3.5" />
                      {ep.status === 'ACTIVE' ? 'Disable' : 'Enable'}
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => openEditModal(ep)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50 transition cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleDelete(ep)}
                      className="inline-flex items-center justify-center rounded-xl bg-white p-1.5 text-slate-400 ring-1 ring-slate-200 hover:bg-rose-50 hover:text-rose-600 hover:ring-rose-200 transition cursor-pointer"
                      title="Delete endpoint"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Subscribed Events */}
                <div className="flex flex-wrap items-center gap-1.5 pl-0 md:pl-12">
                  {(ep.eventTypes || []).map((ev) => (
                    <span
                      key={ev}
                      className="rounded-lg bg-slate-100/90 px-2.5 py-0.5 font-mono text-xs text-slate-700 ring-1 ring-slate-200/60"
                    >
                      {ev}
                    </span>
                  ))}
                </div>

                {/* Signing Secret Vault Strip */}
                <div className="rounded-xl bg-slate-50/90 px-3.5 py-2.5 ring-1 ring-slate-200/70 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Shield className="h-3.5 w-3.5 text-indigo-600 shrink-0" />
                    <span className="text-xs font-medium text-slate-500 shrink-0">
                      Signing secret
                    </span>
                    <code className="text-xs font-mono text-slate-800 truncate">
                      {isRevealed ? ep.secret : maskSecret(ep.secret)}
                    </code>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setRevealedSecrets((prev) => ({ ...prev, [ep.id]: !prev[ep.id] }))
                      }
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-200/70 transition cursor-pointer"
                    >
                      {isRevealed ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                      {isRevealed ? 'Hide' : 'Reveal'}
                    </button>
                    <button
                      type="button"
                      onClick={() => copySecret(ep)}
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-200/70 transition cursor-pointer"
                    >
                      {copiedId === ep.id ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      Copy
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleRotateSecret(ep)}
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50 transition cursor-pointer"
                    >
                      <RotateCw className="h-3.5 w-3.5" />
                      Rotate
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="animate-fade-in-scale w-full max-w-lg rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900">
                {editingEndpoint ? 'Edit webhook endpoint' : 'Add webhook endpoint'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-5">
              {formError && (
                <div className="flex items-start gap-2 rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 ring-1 ring-rose-200">
                  <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                  Endpoint URL
                </label>
                <input
                  type="url"
                  required
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://your-app.com/webhooks"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm font-mono text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-indigo-500 focus:outline-none focus:ring-4 focus:ring-indigo-500/10"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                  Description <span className="text-slate-400 font-normal normal-case">(optional)</span>
                </label>
                <input
                  type="text"
                  maxLength={255}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g., Production Order Service"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-indigo-500 focus:outline-none focus:ring-4 focus:ring-indigo-500/10"
                />
              </div>

              {editingEndpoint && (
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                    Status
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none focus:ring-4 focus:ring-indigo-500/10"
                  >
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="DISABLED">DISABLED</option>
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-2">
                  Subscribed events
                </label>
                <div className="flex flex-wrap gap-2 mb-3">
                  {SUGGESTED_EVENTS.map((ev) => {
                    const active = eventTypes.includes(ev);
                    return (
                      <button
                        key={ev}
                        type="button"
                        onClick={() => toggleEvent(ev)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-mono transition cursor-pointer ring-1 ${
                          active
                            ? 'bg-indigo-50 text-indigo-700 ring-indigo-600/30 font-semibold'
                            : 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {ev}
                      </button>
                    );
                  })}
                </div>

                {eventTypes.some((e) => !SUGGESTED_EVENTS.includes(e)) && (
                  <div className="flex flex-wrap gap-1.5 mb-3">
                    {eventTypes
                      .filter((e) => !SUGGESTED_EVENTS.includes(e))
                      .map((ev) => (
                        <span
                          key={ev}
                          className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-mono text-indigo-700 ring-1 ring-indigo-600/30"
                        >
                          {ev}
                          <button
                            type="button"
                            onClick={() => toggleEvent(ev)}
                            className="hover:text-indigo-900 cursor-pointer"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                  </div>
                )}

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={customEvent}
                    onChange={(e) => setCustomEvent(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addCustomEvent();
                      }
                    }}
                    placeholder="Add custom event (e.g., refund.processed)"
                    className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={addCustomEvent}
                    className="rounded-xl bg-slate-100 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 transition cursor-pointer"
                  >
                    Add
                  </button>
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-indigo-500 disabled:opacity-60 cursor-pointer"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  {editingEndpoint ? 'Save changes' : 'Create endpoint'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
