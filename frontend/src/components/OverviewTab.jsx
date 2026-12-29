import {
  Webhook,
  Send,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  ChevronRight,
  Globe,
  Code2,
} from 'lucide-react';
import { StatusBadge } from './StatusBadge';
import { formatRelativeTime } from '../utils/format';

export function OverviewTab({
  endpoints,
  events,
  deliveries,
  onNavigate,
  onSelectDelivery,
}) {
  const activeEndpoints = endpoints.filter((e) => e.status === 'ACTIVE').length;
  const succeeded = deliveries.filter((d) => d.status === 'SUCCESS').length;
  const retrying = deliveries.filter((d) => d.status === 'RETRYING').length;
  const pending = deliveries.filter(
    (d) => d.status === 'PENDING' || d.status === 'IN_PROGRESS'
  ).length;
  const dead = deliveries.filter((d) => d.status === 'DEAD').length;
  const totalDeliveries = deliveries.length;
  const successRate =
    totalDeliveries > 0 ? Math.round((succeeded / totalDeliveries) * 100) : null;

  const recentDeliveries = deliveries.slice(0, 7);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Overview
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Real-time health of your webhook endpoints and delivery activity.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('integration')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-sm font-medium text-slate-700 ring-1 ring-slate-200/90 hover:bg-slate-50 transition cursor-pointer"
          >
            <Code2 className="h-4 w-4 text-slate-500" />
            API Integration
          </button>
          <button
            type="button"
            onClick={() => onNavigate('endpoints')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-sm font-semibold text-white shadow-xs shadow-indigo-600/20 hover:bg-indigo-500 transition cursor-pointer"
          >
            <Webhook className="h-4 w-4" />
            Add endpoint
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Active endpoints"
          value={activeEndpoints}
          subtext={`${endpoints.length} total registered`}
          icon={<Webhook className="h-4 w-4 text-indigo-600" />}
          accent="bg-indigo-50 ring-indigo-600/10"
        />
        <StatCard
          label="Events sent"
          value={events.length}
          subtext={`${totalDeliveries} deliveries queued`}
          icon={<Send className="h-4 w-4 text-sky-600" />}
          accent="bg-sky-50 ring-sky-600/10"
        />
        <StatCard
          label="Success rate"
          value={successRate !== null ? `${successRate}%` : '—'}
          subtext={`${succeeded} delivered`}
          icon={<CheckCircle2 className="h-4 w-4 text-emerald-600" />}
          accent="bg-emerald-50 ring-emerald-600/10"
        />
        <StatCard
          label="Retrying / Dead"
          value={retrying + dead}
          subtext={
            dead > 0
              ? `${dead} dead · ${retrying} retrying`
              : retrying > 0
                ? `${retrying} scheduled to retry`
                : 'All endpoints healthy'
          }
          icon={
            <AlertTriangle
              className={`h-4 w-4 ${retrying + dead > 0 ? 'text-amber-600' : 'text-slate-400'}`}
            />
          }
          accent={
            retrying + dead > 0
              ? 'bg-amber-50 ring-amber-600/15'
              : 'bg-slate-100 ring-slate-500/10'
          }
        />
      </div>

      {/* Delivery Breakdown Bar */}
      {totalDeliveries > 0 && (
        <div className="rounded-2xl bg-white px-5 py-4 ring-1 ring-slate-200/80 shadow-2xs space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-800">Delivery breakdown</span>
            <div className="flex flex-wrap items-center gap-4 text-slate-500">
              <LegendDot color="bg-emerald-500" label="Success" count={succeeded} />
              <LegendDot color="bg-amber-400" label="Retrying" count={retrying} />
              <LegendDot color="bg-sky-400" label="Pending" count={pending} />
              <LegendDot color="bg-rose-500" label="Dead" count={dead} />
            </div>
          </div>
          <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden flex">
            {succeeded > 0 && (
              <div
                className="bg-emerald-500 transition-all duration-500"
                style={{ width: `${(succeeded / totalDeliveries) * 100}%` }}
              />
            )}
            {retrying > 0 && (
              <div
                className="bg-amber-400 transition-all duration-500"
                style={{ width: `${(retrying / totalDeliveries) * 100}%` }}
              />
            )}
            {pending > 0 && (
              <div
                className="bg-sky-400 transition-all duration-500"
                style={{ width: `${(pending / totalDeliveries) * 100}%` }}
              />
            )}
            {dead > 0 && (
              <div
                className="bg-rose-500 transition-all duration-500"
                style={{ width: `${(dead / totalDeliveries) * 100}%` }}
              />
            )}
          </div>
        </div>
      )}

      {/* Clean Two-Column Dashboard: Recent Deliveries + Endpoints Health */}
      <div className="grid lg:grid-cols-12 gap-6">
        {/* Recent Deliveries */}
        <div className="lg:col-span-7 rounded-2xl bg-white ring-1 ring-slate-200/80 shadow-2xs overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Recent deliveries</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Click any delivery to inspect attempt logs and latency
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('deliveries')}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50 transition cursor-pointer"
            >
              View all
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {recentDeliveries.length === 0 ? (
            <div className="p-10 text-center flex-1 flex flex-col items-center justify-center">
              <div className="h-11 w-11 rounded-2xl bg-slate-100 flex items-center justify-center mb-3">
                <Send className="h-5 w-5 text-slate-400" />
              </div>
              <p className="text-sm font-semibold text-slate-800">No deliveries yet</p>
              <p className="text-xs text-slate-500 mt-1 max-w-xs">
                Register an endpoint and publish your first event via the API to track deliveries here.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('integration')}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 transition cursor-pointer"
              >
                View API Integration
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentDeliveries.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => onSelectDelivery(d)}
                  className="group w-full px-5 py-3.5 flex items-center justify-between gap-4 text-left hover:bg-slate-50/90 transition cursor-pointer"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-slate-900">
                        {d.eventType || 'event'}
                      </span>
                      <span className="text-xs text-slate-300">·</span>
                      <span className="font-mono text-xs text-slate-500 truncate">
                        {d.endpointUrl || d.endpointId}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">
                      Attempts {d.attemptCount}/{d.maxAttempts} · Updated{' '}
                      {formatRelativeTime(d.updatedAt)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <StatusBadge status={d.status} size="xs" />
                    <ChevronRight className="h-4 w-4 text-slate-300 group-hover:text-slate-500 transition" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Registered Endpoints Summary */}
        <div className="lg:col-span-5 rounded-2xl bg-white ring-1 ring-slate-200/80 shadow-2xs overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Endpoints</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Registered webhook destinations
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('endpoints')}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50 transition cursor-pointer"
            >
              Manage
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {endpoints.length === 0 ? (
            <div className="p-10 text-center flex-1 flex flex-col items-center justify-center">
              <div className="h-11 w-11 rounded-2xl bg-slate-100 flex items-center justify-center mb-3">
                <Globe className="h-5 w-5 text-slate-400" />
              </div>
              <p className="text-sm font-semibold text-slate-800">No endpoints yet</p>
              <p className="text-xs text-slate-500 mt-1 max-w-xs">
                Add your first webhook destination URL to start receiving events.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('endpoints')}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 transition cursor-pointer"
              >
                Add endpoint
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {endpoints.slice(0, 6).map((ep) => {
                const epDeliveries = deliveries.filter((d) => d.endpointId === ep.id);
                const epSuccess = epDeliveries.filter((d) => d.status === 'SUCCESS').length;
                const epDead = epDeliveries.filter((d) => d.status === 'DEAD').length;

                return (
                  <div key={ep.id} className="px-5 py-3.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-slate-900 truncate">
                        {ep.url}
                      </span>
                      <StatusBadge status={ep.status} size="xs" />
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span className="truncate">
                        {(ep.eventTypes || []).join(', ')}
                      </span>
                      <span className="shrink-0 font-mono">
                        <span className="text-emerald-700">{epSuccess} ok</span>
                        {epDead > 0 && <span className="text-rose-600"> · {epDead} dead</span>}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function StatCard({ label, value, subtext, icon, accent }) {
  return (
    <div className="rounded-2xl bg-white p-5 ring-1 ring-slate-200/80 shadow-2xs hover:ring-slate-300/80 transition">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-slate-500">{label}</span>
        <div
          className={`flex h-8 w-8 items-center justify-center rounded-xl ring-1 ring-inset ${accent}`}
        >
          {icon}
        </div>
      </div>
      <div className="mt-3 font-display text-2xl font-bold tracking-tight text-slate-900">
        {value}
      </div>
      <div className="mt-1 text-xs text-slate-500">{subtext}</div>
    </div>
  );
}

function LegendDot({ color, label, count }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`h-2 w-2 rounded-full ${color}`} />
      <span>{label}</span>
      <span className="font-mono font-semibold text-slate-700">{count}</span>
    </span>
  );
}
