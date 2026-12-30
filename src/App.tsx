import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  BarChart3,
  CheckCircle2,
  ClipboardList,
  LayoutDashboard,
  LogIn,
  LogOut,
  MapPin,
  Menu,
  PlusCircle,
  ShieldCheck,
  Users,
  X,
  AlertCircle,
} from 'lucide-react';
import {
  AppLanguage,
  HazardReport,
  HazardSeverity,
  HazardSource,
  HazardStatus,
  HazardType,
  PageRoute,
  UserProfile,
} from './types';
import {
  adminUpdateHazardStatus,
  auth,
  createHazardReport,
  deleteHazardReport,
  ensureUserProfile,
  isUserAdmin,
  seedPilotHazards,
  signInWithGoogle,
  signOutUser,
  subscribeHazards,
  verifyExistingHazard,
} from './firebase';
import { DashboardPage } from './components/DashboardPage';
import { LiveMapPage } from './components/LiveMapPage';
import { ReportIssuePage } from './components/ReportIssuePage';
import { ReportsPage } from './components/ReportsPage';
import { ManageIssuesPage } from './components/ManageIssuesPage';
import { AnalyticsPage } from './components/AnalyticsPage';
import { UsersPage } from './components/UsersPage';

const NAV_ITEMS: Array<{
  id: PageRoute;
  label: string;
  labelTe: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'dashboard', label: 'Dashboard', labelTe: 'డ్యాష్‌బోర్డ్', icon: LayoutDashboard },
  { id: 'map', label: 'Live Map', labelTe: 'లైవ్ మ్యాప్', icon: MapPin },
  { id: 'report', label: 'Add Road Issue', labelTe: 'సమస్య నమోదు', icon: PlusCircle },
  { id: 'reports', label: 'Reports', labelTe: 'నివేదికలు', icon: ClipboardList },
  { id: 'manage', label: 'Manage Issues', labelTe: 'నిర్వహణ', icon: ShieldCheck },
  { id: 'analytics', label: 'Analytics', labelTe: 'అనలిటిక్స్', icon: BarChart3 },
  { id: 'users', label: 'Users', labelTe: 'యూజర్లు', icon: Users },
];

const PAGE_TITLES: Record<PageRoute, { title: string; titleTe: string }> = {
  dashboard: { title: 'Dashboard', titleTe: 'డ్యాష్‌బోర్డ్' },
  map: { title: 'Live Hazard Map & Ride Simulation', titleTe: 'లైవ్ హజార్డ్ మ్యాప్' },
  report: { title: 'Add Road Issue', titleTe: 'రోడ్ సమస్యను నమోదు చేయండి' },
  reports: { title: 'Reports Directory', titleTe: 'రోడ్ నివేదికలు' },
  manage: { title: 'Manage Issues', titleTe: 'సమస్యల నిర్వహణ' },
  analytics: { title: 'Road Safety Analytics', titleTe: 'రోడ్ భద్రత అనలిటిక్స్' },
  users: { title: 'User Management', titleTe: 'యూజర్ నిర్వహణ' },
};

export default function App() {
  const [page, setPage] = useState<PageRoute>('dashboard');
  const [language, setLanguage] = useState<AppLanguage>('en');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [hazards, setHazards] = useState<HazardReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedHazardId, setSelectedHazardId] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const isTe = language === 'te';
  const admin = isUserAdmin(user, profile);

  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    window.setTimeout(() => setToast(null), 4200);
  }, []);

  // Listen for Demo Key Google Maps quota exceeded event
  useEffect(() => {
    const handler = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handler);
    return () => window.removeEventListener('gmp-quota-exceeded', handler);
  }, []);

  // Subscribe to Firebase Auth
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        ensureUserProfile(nextUser)
          .then((p) => setProfile(p))
          .catch((err) => console.error('Profile sync error:', err));
      } else {
        setProfile(null);
      }
    });
    return unsub;
  }, []);

  // Real-time Firestore hazards listener (public read, zero PII)
  useEffect(() => {
    const unsub = subscribeHazards(
      (items) => {
        setHazards(items);
        setLoading(false);
      },
      (err) => {
        console.error('Hazards subscription error:', err);
        setLoading(false);
        showToast('error', 'Unable to sync road hazards right now.');
      },
    );
    return unsub;
  }, [showToast]);

  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
      showToast('success', 'Signed in to RoadGuard.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Sign-in was canceled.');
    }
  };

  const handleSignOut = async () => {
    try {
      await signOutUser();
      showToast('success', 'Signed out.');
    } catch {
      showToast('error', 'Unable to sign out right now.');
    }
  };

  const handleSeedPilotData = async () => {
    if (!user) {
      await handleSignIn();
      return;
    }
    setSeeding(true);
    try {
      const count = await seedPilotHazards(user);
      showToast('success', `Loaded ${count} Rajamahendravaram pilot road hazards.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to load pilot data.');
    } finally {
      setSeeding(false);
    }
  };

  const handleVerifyHazard = async (hazard: HazardReport) => {
    if (!user) {
      await handleSignIn();
      return;
    }
    try {
      const res = await verifyExistingHazard(hazard, user, profile);
      if (res.alreadyVerified) {
        showToast('success', 'You have already verified this road hazard.');
      } else if (res.newStatus === 'verified' && hazard.status === 'pending') {
        showToast(
          'success',
          `Confirmed (${res.newCount}/5). Hazard promoted to Verified high-confidence status.`,
        );
      } else {
        showToast('success', `Confirmed hazard (${res.newCount}/5 reports).`);
      }
      if (!res.alreadyVerified && profile) {
        setProfile({ ...profile, verificationsCount: profile.verificationsCount + 1 });
      }
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Verification failed.');
    }
  };

  const handleUpdateStatus = async (hazard: HazardReport, status: HazardStatus) => {
    try {
      await adminUpdateHazardStatus(hazard.id, status);
      showToast('success', `Updated "${hazard.title}" to ${status}.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Status update failed.');
    }
  };

  const handleDeleteHazard = async (hazard: HazardReport) => {
    try {
      await deleteHazardReport(hazard.id);
      if (selectedHazardId === hazard.id) setSelectedHazardId(null);
      showToast('success', 'Deleted hazard report.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Unable to delete report.');
    }
  };

  const handleSubmitReport = async (payload: {
    type: HazardType;
    severity: HazardSeverity;
    title: string;
    description: string;
    area: string;
    roadName: string;
    lat: number;
    lng: number;
    photoUrl?: string;
    source: HazardSource;
    aiConfidence: number;
    aiSummary: string;
  }) => {
    if (!user) {
      await handleSignIn();
      return;
    }
    await createHazardReport({ ...payload, user, profile });
    if (profile) {
      setProfile({ ...profile, reportsCount: profile.reportsCount + 1 });
    }
    showToast('success', 'New road hazard published to Live Map.');
  };

  const navigate = (nextPage: PageRoute) => {
    setPage(nextPage);
    setMobileMenuOpen(false);
  };

  const openHazardOnMap = (hazardId: string) => {
    setSelectedHazardId(hazardId);
    setPage('map');
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-slate-950/50 z-40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Left Sidebar Navigation */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-60 bg-slate-900 text-slate-200 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800 shrink-0">
          <button
            type="button"
            onClick={() => navigate('dashboard')}
            className="text-lg font-bold tracking-tight text-white whitespace-nowrap cursor-pointer"
          >
            RoadGuard
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden text-slate-400 hover:text-white cursor-pointer"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = page === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{isTe ? item.labelTe : item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Sidebar Footer: Language Toggle + Auth */}
        <div className="p-3 border-t border-slate-800 space-y-2.5 shrink-0">
          <div className="flex items-center gap-1 p-1 bg-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                language === 'en' ? 'bg-white text-slate-900' : 'text-slate-400 hover:text-white'
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => setLanguage('te')}
              className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                language === 'te' ? 'bg-white text-slate-900' : 'text-slate-400 hover:text-white'
              }`}
            >
              తెలుగు
            </button>
          </div>

          {user ? (
            <div className="flex items-center justify-between gap-2 px-2 py-1.5">
              <div className="min-w-0">
                <div className="text-xs font-medium text-white truncate">
                  {profile?.displayName || user.displayName || 'Rider'}
                </div>
                <div className="text-[11px] text-slate-400 capitalize">
                  {admin ? 'Admin' : profile?.role || 'User'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  void handleSignOut();
                }}
                aria-label="Sign out"
                className="p-1.5 text-slate-400 hover:text-white rounded-md hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                void handleSignIn();
              }}
              className="w-full flex items-center justify-center gap-2 py-2 px-3 text-xs font-medium text-slate-900 bg-white hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" />
              Sign in with Google
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Maps Demo Quota Banner (Case A — required non-intrusive top bar) */}
        {mapsQuotaExceeded && (
          <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
            <span>
              Google Maps Platform quota reached. If you are the app owner, visit{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-amber-950 hover:text-amber-800"
              >
                maps developer site
              </a>{' '}
              for instructions to update your account.
            </span>
          </div>
        )}

        {/* Top Bar Contract: Breadcrumb/Title — Single Primary Action */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-lg font-semibold text-slate-900 truncate">
              {isTe ? PAGE_TITLES[page].titleTe : PAGE_TITLES[page].title}
            </h1>
          </div>

          <button
            type="button"
            onClick={() => navigate('report')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            {isTe ? 'సమస్య నమోదు' : 'Report Issue'}
          </button>
        </header>

        {/* Scrollable Workspace Viewport */}
        <main className="flex-1 p-4 sm:p-6 overflow-y-auto">
          <div className="max-w-[1280px] mx-auto">
            {toast && (
              <div
                className={`mb-4 px-4 py-2.5 rounded-lg border text-xs font-medium flex items-center gap-2 ${
                  toast.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-800'
                }`}
              >
                {toast.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{toast.message}</span>
              </div>
            )}

            {page === 'dashboard' && (
              <DashboardPage
                hazards={hazards}
                loading={loading}
                language={language}
                isSignedIn={Boolean(user)}
                seeding={seeding}
                onSeedPilotData={() => {
                  void handleSeedPilotData();
                }}
                onNavigate={navigate}
                onSelectHazardOnMap={openHazardOnMap}
                onRequestSignIn={() => {
                  void handleSignIn();
                }}
              />
            )}

            {page === 'map' && (
              <LiveMapPage
                hazards={hazards}
                language={language}
                selectedHazardId={selectedHazardId}
                isSignedIn={Boolean(user)}
                isAdmin={admin}
                onSelectHazard={setSelectedHazardId}
                onVerifyHazard={handleVerifyHazard}
                onMarkFixed={(h) => handleUpdateStatus(h, 'fixed')}
                onQuotaExceeded={() => setMapsQuotaExceeded(true)}
              />
            )}

            {page === 'report' && (
              <ReportIssuePage
                hazards={hazards}
                language={language}
                isSignedIn={Boolean(user)}
                onRequestSignIn={() => {
                  void handleSignIn();
                }}
                onSubmitReport={handleSubmitReport}
                onVerifyDuplicate={handleVerifyHazard}
              />
            )}

            {page === 'reports' && (
              <ReportsPage
                hazards={hazards}
                language={language}
                onViewOnMap={openHazardOnMap}
              />
            )}

            {page === 'manage' && (
              <ManageIssuesPage
                hazards={hazards}
                isSignedIn={Boolean(user)}
                isAdmin={admin}
                onRequestSignIn={() => {
                  void handleSignIn();
                }}
                onVerifyHazard={handleVerifyHazard}
                onUpdateStatus={handleUpdateStatus}
                onDeleteHazard={handleDeleteHazard}
              />
            )}

            {page === 'analytics' && <AnalyticsPage hazards={hazards} />}

            {page === 'users' && (
              <UsersPage
                profile={profile}
                isSignedIn={Boolean(user)}
                isAdmin={admin}
                onRequestSignIn={() => {
                  void handleSignIn();
                }}
              />
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
