import { useCallback, useEffect, useState } from 'react';
import {
  Webhook,
  LayoutDashboard,
  Activity,
  Code2,
  Users,
  LogOut,
  Key,
  Copy,
  Check,
  Loader2,
  Menu,
  X,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import {
  api,
  getStoredToken,
  setStoredToken,
  subscribeSlowRequest,
} from './api/client';
import { maskSecret } from './utils/format';
import { AuthPage } from './components/AuthPage';
import { OverviewTab } from './components/OverviewTab';
import { EndpointsTab } from './components/EndpointsTab';
import { DeliveriesTab } from './components/DeliveriesTab';
import { DeliveryDetailModal } from './components/DeliveryDetailModal';
import { IntegrationTab } from './components/IntegrationTab';
import { AdminTab } from './components/AdminTab';

const TAB_TITLES = {
  overview: 'Overview',
  endpoints: 'Endpoints',
  deliveries: 'Deliveries',
  integration: 'Integration',
  admin: 'Accounts',
};

export default function App() {
  const [user, setUser] = useState(null);
  const [bootstrapping, setBootstrapping] = useState(true);
  const [slowServer, setSlowServer] = useState(false);

  const [activeTab, setActiveTab] = useState('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [endpoints, setEndpoints] = useState([]);
  const [events, setEvents] = useState([]);
  const [deliveries, setDeliveries] = useState([]);

  const [autoRefresh, setAutoRefresh] = useState(true);
  const [selectedDelivery, setSelectedDelivery] = useState(null);
  const [copiedApiKey, setCopiedApiKey] = useState(false);
  const [toast, setToast] = useState(null);

  const notify = useCallback((message, type = 'success') => {
    setToast({ message, type });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => subscribeSlowRequest(setSlowServer), []);

  const handleLogout = useCallback(() => {
    setStoredToken(null);
    setUser(null);
    setEndpoints([]);
    setEvents([]);
    setDeliveries([]);
    setSelectedDelivery(null);
    setActiveTab('overview');
  }, []);

  const refreshWorkspace = useCallback(async () => {
    try {
      const [eps, evs, dels] = await Promise.all([
        api.listEndpoints(),
        api.listEvents(),
        api.listDeliveries(),
      ]);
      setEndpoints(eps || []);
      setEvents(evs || []);
      setDeliveries(dels || []);

      setSelectedDelivery((current) => {
        if (!current) return null;
        return (dels || []).find((d) => d.id === current.id) || current;
      });
    } catch (err) {
      if (err.status === 401) {
        handleLogout();
      }
    }
  }, [handleLogout]);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setBootstrapping(false);
      return;
    }

    api
      .me()
      .then((profile) => {
        setUser(profile);
        return refreshWorkspace();
      })
      .catch(() => {
        setStoredToken(null);
        setUser(null);
      })
      .finally(() => setBootstrapping(false));
  }, [refreshWorkspace]);

  useEffect(() => {
    if (!user || !autoRefresh) return;
    const interval = setInterval(() => {
      refreshWorkspace();
    }, 3000);
    return () => clearInterval(interval);
  }, [user, autoRefresh, refreshWorkspace]);

  async function handleAuthenticated(authResponse) {
    setStoredToken(authResponse.token);
    setUser({
      userId: authResponse.userId,
      email: authResponse.email,
      role: authResponse.role,
      apiKey: authResponse.apiKey,
    });
    await refreshWorkspace();
  }

  async function copyApiKey() {
    if (!user?.apiKey) return;
    try {
      await navigator.clipboard.writeText(user.apiKey);
      setCopiedApiKey(true);
      notify('API key copied to clipboard');
      setTimeout(() => setCopiedApiKey(false), 1800);
    } catch {
      notify('Copy failed', 'error');
    }
  }

  if (bootstrapping) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center gap-3 text-slate-600">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-lg shadow-indigo-600/20">
          <Webhook className="h-5 w-5 animate-pulse" />
        </div>
        <span className="text-sm font-medium text-slate-700">Loading workspace...</span>
        {slowServer && (
          <span className="text-xs text-slate-400">
            Waking up server — this may take a few seconds...
          </span>
        )}
      </div>
    );
  }

  if (!user) {
    return <AuthPage onAuthenticated={handleAuthenticated} slowServer={slowServer} />;
  }

  const deadCount = deliveries.filter((d) => d.status === 'DEAD').length;
  const userInitial = (user.email || 'U').slice(0, 1).toUpperCase();

  const navItems = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'endpoints', label: 'Endpoints', icon: Webhook, badge: endpoints.length },
    {
      id: 'deliveries',
      label: 'Deliveries',
      icon: Activity,
      badge: deadCount > 0 ? deadCount : null,
      badgeTone: 'danger',
    },
    { id: 'integration', label: 'Integration', icon: Code2 },
    ...(user.role === 'ADMIN' ? [{ id: 'admin', label: 'Accounts', icon: Users }] : []),
  ];

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 border-r border-slate-200/80 bg-white sticky top-0 h-screen">
        {/* Brand */}
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-indigo-500 text-white shadow-sm shadow-indigo-600/20">
              <Webhook className="h-4 w-4" />
            </div>
            <span className="font-display text-base font-bold tracking-tight text-slate-900">
              HookRelay
            </span>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-medium ${
              autoRefresh
                ? 'bg-emerald-500/10 text-emerald-700'
                : 'bg-slate-100 text-slate-500'
            }`}
            title={autoRefresh ? 'Live polling every 3s' : 'Live polling paused'}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                autoRefresh ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
              }`}
            />
            {autoRefresh ? 'Live' : 'Paused'}
          </span>
        </div>

        {/* Navigation */}
        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          <div className="px-3 pt-2 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Workspace
          </div>
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`group relative w-full flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition cursor-pointer ${
                  active
                    ? 'bg-indigo-50/90 text-indigo-700 shadow-2xs ring-1 ring-indigo-600/10'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon
                    className={`h-4 w-4 transition ${
                      active ? 'text-indigo-600' : 'text-slate-400 group-hover:text-slate-600'
                    }`}
                  />
                  {item.label}
                </span>
                {item.badge !== undefined && item.badge !== null && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      item.badgeTone === 'danger'
                        ? 'bg-rose-500/10 text-rose-700'
                        : active
                          ? 'bg-indigo-600/10 text-indigo-700'
                          : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* User Footer */}
        <div className="p-3 border-t border-slate-100 space-y-2.5">
          <div className="flex items-center gap-3 rounded-xl bg-slate-50/90 p-2.5 ring-1 ring-slate-200/70">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-slate-800 to-slate-700 text-xs font-bold text-white">
              {userInitial}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-slate-900 truncate">{user.email}</div>
              <div className="text-[10px] font-medium text-slate-500 uppercase tracking-wider">
                {user.role || 'CLIENT'}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-slate-600 ring-1 ring-slate-200/80 hover:bg-slate-50 hover:text-slate-900 transition cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Sticky Top Header */}
        <header className="h-16 bg-white/85 backdrop-blur-md border-b border-slate-200/80 px-4 sm:px-7 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen((v) => !v)}
              className="lg:hidden rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
            >
              {mobileNavOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <div className="flex items-center gap-2 text-sm">
              <span className="hidden lg:inline text-slate-400">HookRelay</span>
              <span className="hidden lg:inline text-slate-300">/</span>
              <span className="font-semibold text-slate-900">
                {TAB_TITLES[activeTab] || 'Workspace'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {slowServer && (
              <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-amber-700 bg-amber-50 px-2.5 py-1 rounded-full ring-1 ring-amber-200">
                <Loader2 className="h-3 w-3 animate-spin" />
                Connecting...
              </span>
            )}

            <button
              type="button"
              onClick={copyApiKey}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-1.5 text-xs text-slate-700 ring-1 ring-slate-200/90 hover:bg-slate-100 transition cursor-pointer"
              title="Click to copy your X-API-Key"
            >
              <Key className="h-3.5 w-3.5 text-indigo-600" />
              <span className="hidden md:inline text-slate-500">API Key</span>
              <code className="font-mono text-slate-800">{maskSecret(user.apiKey)}</code>
              {copiedApiKey ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-slate-400" />
              )}
            </button>
          </div>
        </header>

        {/* Mobile Nav Drawer */}
        {mobileNavOpen && (
          <div className="lg:hidden bg-white border-b border-slate-200 px-4 py-3 space-y-1 animate-fade-in-scale">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileNavOpen(false);
                  }}
                  className={`w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium ${
                    activeTab === item.id
                      ? 'bg-indigo-50 text-indigo-700'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={handleLogout}
              className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-rose-600 hover:bg-rose-50"
            >
              <LogOut className="h-4 w-4" />
              Sign out ({user.email})
            </button>
          </div>
        )}

        {/* Active Workspace Tab */}
        <main className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-7 py-7">
          {activeTab === 'overview' && (
            <OverviewTab
              endpoints={endpoints}
              events={events}
              deliveries={deliveries}
              onNavigate={setActiveTab}
              onSelectDelivery={setSelectedDelivery}
            />
          )}
          {activeTab === 'endpoints' && (
            <EndpointsTab
              endpoints={endpoints}
              deliveries={deliveries}
              onRefresh={refreshWorkspace}
              onNotify={notify}
            />
          )}
          {activeTab === 'deliveries' && (
            <DeliveriesTab
              deliveries={deliveries}
              autoRefresh={autoRefresh}
              onToggleAutoRefresh={() => setAutoRefresh((v) => !v)}
              onRefresh={refreshWorkspace}
              onSelectDelivery={setSelectedDelivery}
              onNotify={notify}
            />
          )}
          {activeTab === 'integration' && (
            <IntegrationTab
              user={user}
              endpoints={endpoints}
              onNavigate={setActiveTab}
              onNotify={notify}
            />
          )}
          {activeTab === 'admin' && user.role === 'ADMIN' && (
            <AdminTab onNotify={notify} />
          )}
        </main>
      </div>

      {/* Delivery Attempt Timeline Slide-Over */}
      <DeliveryDetailModal
        delivery={selectedDelivery}
        onClose={() => setSelectedDelivery(null)}
        onReplayed={(updated) => {
          setSelectedDelivery(updated);
          refreshWorkspace();
        }}
        onNotify={notify}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 animate-fade-in-scale inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium shadow-xl ring-1 ${
            toast.type === 'error'
              ? 'bg-rose-600 text-white ring-rose-500'
              : 'bg-slate-900 text-white ring-slate-800'
          }`}
        >
          {toast.type === 'error' ? (
            <AlertCircle className="h-4 w-4 text-rose-200 shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
