import { useState } from 'react';
import {
  Webhook,
  ShieldCheck,
  RefreshCw,
  ArrowRight,
  Loader2,
  AlertCircle,
  KeyRound,
  Globe,
  ShieldAlert,
  Clock,
  RotateCcw,
  Eye,
  EyeOff,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { api } from '../api/client';

export function AuthPage({ onAuthenticated, slowServer }) {
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const result =
        mode === 'register'
          ? await api.register(email, password)
          : await api.login(email, password);
      onAuthenticated(result);
    } catch (err) {
      setError(err.message || 'Authentication failed');
    } finally {
      setLoading(false);
    }
  }

  function focusAuth(nextMode) {
    setMode(nextMode);
    setError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col text-slate-900">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-slate-200/75 bg-white/80 backdrop-blur-lg">
        <div className="mx-auto max-w-6xl px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-indigo-500 text-white shadow-sm shadow-indigo-600/20">
              <Webhook className="h-5 w-5" />
            </div>
            <span className="font-display text-lg font-bold tracking-tight text-slate-900">
              HookRelay
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-slate-600">
            <a href="#workflow" className="hover:text-slate-900 transition">
              Workflow
            </a>
            <a href="#features" className="hover:text-slate-900 transition">
              Features
            </a>
          </nav>

          <div className="flex items-center gap-2 text-sm">
            <button
              type="button"
              onClick={() => focusAuth('login')}
              className={`px-3.5 py-1.5 rounded-lg font-medium transition cursor-pointer ${
                mode === 'login'
                  ? 'text-indigo-700 bg-indigo-50'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => focusAuth('register')}
              className="px-4 py-1.5 rounded-lg font-semibold bg-slate-900 text-white hover:bg-slate-800 shadow-xs transition cursor-pointer"
            >
              Get started
            </button>
          </div>
        </div>
      </header>

      {/* Hero + Auth Section */}
      <section className="relative overflow-hidden border-b border-slate-200/80 bg-white">
        <div className="pointer-events-none absolute inset-0 bg-dot-grid opacity-55" />
        <div className="pointer-events-none absolute inset-0 bg-hero-glow" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-white to-transparent" />

        <div className="relative mx-auto max-w-6xl px-6 py-12 lg:py-16 grid lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left: Product Hero + Interactive Code Preview */}
          <div className="lg:col-span-7 space-y-7">
            <div className="space-y-4">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/90 px-3 py-1 text-xs font-medium text-indigo-700 ring-1 ring-indigo-600/20 shadow-2xs backdrop-blur-xs">
                <span className="h-1.5 w-1.5 rounded-full bg-indigo-600" />
                Webhook Delivery Platform
              </div>
              <h1 className="font-display text-4xl sm:text-5xl lg:text-[52px] font-extrabold tracking-tight text-slate-900 leading-[1.06]">
                Webhooks, delivered{' '}
                <span className="bg-gradient-to-r from-indigo-600 to-sky-600 bg-clip-text text-transparent">
                  reliably.
                </span>
              </h1>
              <p className="text-base sm:text-lg text-slate-600 max-w-xl leading-relaxed">
                Send signed HTTP webhooks to your users&apos; URLs with automatic retries,
                complete delivery logs, and one-click replay—all from one API and dashboard.
              </p>
            </div>

            {/* Crisp Value Pillars */}
            <div className="grid sm:grid-cols-3 gap-4 pt-2">
              <Pillar
                icon={<Globe className="h-4 w-4 text-indigo-600" />}
                title="Any HTTPS URL"
                text="Deliver to customer endpoints with zero client setup."
              />
              <Pillar
                icon={<RefreshCw className="h-4 w-4 text-indigo-600" />}
                title="Automatic retries"
                text="Recover gracefully from outages with backoff and replay."
              />
              <Pillar
                icon={<ShieldCheck className="h-4 w-4 text-indigo-600" />}
                title="Signed payloads"
                text="Verify every request with per-endpoint signing secrets."
              />
            </div>
          </div>

          {/* Right: Elevated Auth Card */}
          <div className="lg:col-span-5">
            <div className="relative rounded-2xl bg-white shadow-xl shadow-slate-900/[0.06] ring-1 ring-slate-200/90 overflow-hidden">
              <div className="h-1 w-full bg-gradient-to-r from-indigo-600 via-violet-500 to-sky-500" />

              <div className="p-7 sm:p-8">
                <div className="mb-6">
                  <h2 className="font-display text-xl font-bold text-slate-900">
                    {mode === 'register' ? 'Create your workspace' : 'Welcome back'}
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    {mode === 'register'
                      ? 'Start routing and monitoring webhooks in seconds.'
                      : 'Sign in to manage endpoints, logs, and deliveries.'}
                  </p>
                </div>

                {/* Segmented Mode Switcher */}
                <div className="grid grid-cols-2 rounded-xl bg-slate-100/90 p-1 mb-6 text-sm font-medium">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setError('');
                    }}
                    className={`rounded-lg py-2 transition cursor-pointer ${
                      mode === 'login'
                        ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/60'
                        : 'text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    Sign in
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register');
                      setError('');
                    }}
                    className={`rounded-lg py-2 transition cursor-pointer ${
                      mode === 'register'
                        ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/60'
                        : 'text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    Create account
                  </button>
                </div>

                {slowServer && (
                  <div className="mb-4 flex items-center gap-2 rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800 ring-1 ring-amber-200/80">
                    <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                    <span>Waking up server — first request may take a few seconds...</span>
                  </div>
                )}

                {error && (
                  <div className="mb-4 flex items-start gap-2 rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 ring-1 ring-rose-200/80">
                    <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                      Email address
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@company.com"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-indigo-500 focus:outline-none focus:ring-4 focus:ring-indigo-500/10 transition"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                      Password
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="At least 8 characters"
                        className="w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-3.5 pr-10 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-indigo-500 focus:outline-none focus:ring-4 focus:ring-indigo-500/10 transition"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                        tabIndex={-1}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full mt-1 inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-indigo-600/20 hover:bg-indigo-500 focus:outline-none focus:ring-4 focus:ring-indigo-500/25 disabled:opacity-60 transition cursor-pointer"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        {mode === 'register' ? 'Creating workspace...' : 'Signing in...'}
                      </>
                    ) : (
                      <>
                        {mode === 'register' ? 'Create free account' : 'Sign in'}
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </form>

                <div className="mt-6 pt-5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                  <span>
                    {mode === 'login' ? "Don't have an account?" : 'Already have an account?'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setMode(mode === 'login' ? 'register' : 'login');
                      setError('');
                    }}
                    className="font-semibold text-indigo-600 hover:text-indigo-500 cursor-pointer"
                  >
                    {mode === 'login' ? 'Create account' : 'Sign in'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Workflow + Visual Delivery Recovery Preview */}
      <section id="workflow" className="mx-auto w-full max-w-6xl px-6 py-16 lg:py-20">
        <div className="grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 space-y-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                Workflow
              </p>
              <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                One API call to notify every subscriber
              </h2>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Offload webhook routing, cryptographic signing, retry scheduling, and delivery
                observability from your core backend.
              </p>
            </div>

            <div className="space-y-4">
              <StepRow
                number="01"
                title="Register endpoints"
                description="Add destination URLs, subscribe to event types, and manage per-endpoint signing secrets."
              />
              <StepRow
                number="02"
                title="Send events once"
                description="Call POST /api/v1/events with your API key and get an immediate 202 Accepted response."
              />
              <StepRow
                number="03"
                title="Deliver, retry & replay"
                description="Track every attempt's status code and latency, recover automatically from downtime, and replay failed webhooks anytime."
              />
            </div>
          </div>

          {/* Visual Attempt Recovery Timeline Card */}
          <div className="lg:col-span-6">
            <div className="rounded-2xl bg-white p-6 shadow-lg shadow-slate-900/[0.04] ring-1 ring-slate-200/90 space-y-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-900">
                      payment.success
                    </span>
                    <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 ring-1 ring-emerald-600/20">
                      DELIVERED
                    </span>
                  </div>
                  <p className="font-mono text-[11px] text-slate-500 mt-1">
                    https://api.acmeshop.com/webhooks/orders
                  </p>
                </div>
                <span className="font-mono text-[11px] text-slate-400">3 attempts</span>
              </div>

              <div className="relative pl-6 space-y-4 before:absolute before:left-[9px] before:top-2 before:bottom-2 before:w-px before:bg-slate-200">
                <TimelinePreviewRow
                  ok={false}
                  attempt="Attempt #1"
                  status="HTTP 503"
                  meta="118ms · Service Unavailable"
                  note="Retry scheduled in 10s"
                />
                <TimelinePreviewRow
                  ok={false}
                  attempt="Attempt #2"
                  status="HTTP 503"
                  meta="94ms · Service Unavailable"
                  note="Retry scheduled in 20s"
                />
                <TimelinePreviewRow
                  ok={true}
                  attempt="Attempt #3"
                  status="HTTP 200"
                  meta="24ms · HMAC Verified"
                  note="Marked SUCCESS"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Feature Grid */}
      <section id="features" className="border-t border-slate-200/80 bg-white">
        <div className="mx-auto max-w-6xl px-6 py-16 lg:py-20 space-y-10">
          <div className="max-w-xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
              Capabilities
            </p>
            <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              Built for production webhook workflows
            </h2>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            <FeatureCard
              icon={<Globe className="h-4 w-4 text-indigo-600" />}
              title="Endpoint subscriptions"
              description="Route each event to multiple URLs, filter by event type, and enable or pause endpoints anytime."
            />
            <FeatureCard
              icon={<Clock className="h-4 w-4 text-indigo-600" />}
              title="Scheduled retries & timeouts"
              description="Retry failed deliveries with increasing backoff, enforce strict timeouts, and isolate failing URLs."
            />
            <FeatureCard
              icon={<ShieldCheck className="h-4 w-4 text-indigo-600" />}
              title="Payload signatures"
              description="Authenticate every webhook with timestamped HMAC-SHA256 signatures and one-click secret rotation."
            />
            <FeatureCard
              icon={<KeyRound className="h-4 w-4 text-indigo-600" />}
              title="Idempotency keys"
              description="Prevent duplicate deliveries when your backend retries requests over unreliable networks."
            />
            <FeatureCard
              icon={<RotateCcw className="h-4 w-4 text-indigo-600" />}
              title="Logs & instant replay"
              description="Inspect status codes, response bodies, and latency per attempt—and replay failures individually or in bulk."
            />
            <FeatureCard
              icon={<ShieldAlert className="h-4 w-4 text-indigo-600" />}
              title="Endpoint circuit breaker"
              description="Automatically pauses persistently unreachable endpoints after repeated failures to protect delivery throughput."
            />
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200/80 bg-[#F8FAFC]">
        <div className="mx-auto max-w-6xl px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm">
          <div className="flex items-center gap-2 text-slate-600">
            <div className="flex h-6 w-6 items-center justify-center rounded-md bg-indigo-600 text-white">
              <Webhook className="h-3.5 w-3.5" />
            </div>
            <span className="font-display font-bold text-slate-900">HookRelay</span>
          </div>
          <div className="flex items-center gap-5 text-xs font-medium">
            <button
              type="button"
              onClick={() => focusAuth('register')}
              className="text-indigo-600 hover:text-indigo-500 cursor-pointer"
            >
              Create account
            </button>
            <button
              type="button"
              onClick={() => focusAuth('login')}
              className="text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Sign in
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}

function Pillar({ icon, title, text }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-2">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-50 ring-1 ring-indigo-600/10">
          {icon}
        </div>
        <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      </div>
      <p className="text-xs text-slate-600 leading-relaxed">{text}</p>
    </div>
  );
}

function StepRow({ number, title, description }) {
  return (
    <div className="flex items-start gap-4 rounded-xl bg-white p-4 ring-1 ring-slate-200/80 shadow-2xs">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 font-mono text-xs font-bold text-indigo-700 ring-1 ring-indigo-600/15">
        {number}
      </span>
      <div>
        <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
        <p className="mt-0.5 text-xs text-slate-600 leading-relaxed">{description}</p>
      </div>
    </div>
  );
}

function TimelinePreviewRow({ ok, attempt, status, meta, note }) {
  return (
    <div className="relative">
      <span
        className={`absolute -left-6 top-1 flex h-[19px] w-[19px] items-center justify-center rounded-full bg-white ring-2 ${
          ok ? 'ring-emerald-500 text-emerald-600' : 'ring-rose-400 text-rose-500'
        }`}
      >
        {ok ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
      </span>
      <div className="rounded-xl bg-slate-50/80 p-3 ring-1 ring-slate-200/70 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-900">{attempt}</span>
            <span
              className={`rounded px-1.5 py-0.5 font-mono text-[11px] font-medium ${
                ok ? 'bg-emerald-500/10 text-emerald-700' : 'bg-rose-500/10 text-rose-700'
              }`}
            >
              {status}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 mt-0.5 font-mono">{meta}</p>
        </div>
        <span
          className={`text-[11px] font-medium ${ok ? 'text-emerald-700' : 'text-amber-700'}`}
        >
          {note}
        </span>
      </div>
    </div>
  );
}

function FeatureCard({ icon, title, description }) {
  return (
    <div className="group rounded-2xl bg-[#F8FAFC] p-5 ring-1 ring-slate-200/80 hover:bg-white hover:shadow-md hover:shadow-slate-900/[0.04] hover:ring-indigo-200/80 transition duration-200 space-y-3">
      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white ring-1 ring-slate-200/80 group-hover:ring-indigo-200 group-hover:bg-indigo-50/60 transition">
        {icon}
      </div>
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      <p className="text-xs text-slate-600 leading-relaxed">{description}</p>
    </div>
  );
}
