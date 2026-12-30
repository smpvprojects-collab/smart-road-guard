import { useMemo } from 'react';
import { ArrowRight, MapPin, PlusCircle, ShieldAlert, CheckCircle2, Database } from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import {
  AppLanguage,
  HAZARD_META,
  HazardReport,
  PageRoute,
  SEVERITY_LABEL,
  STATUS_LABEL,
} from '../types';
import { SafeImage } from './SafeImage';

interface DashboardPageProps {
  hazards: HazardReport[];
  loading: boolean;
  language: AppLanguage;
  isSignedIn: boolean;
  seeding: boolean;
  onSeedPilotData: () => void;
  onNavigate: (page: PageRoute) => void;
  onSelectHazardOnMap: (hazardId: string) => void;
  onRequestSignIn: () => void;
}

export function DashboardPage({
  hazards,
  loading,
  language,
  isSignedIn,
  seeding,
  onSeedPilotData,
  onNavigate,
  onSelectHazardOnMap,
  onRequestSignIn,
}: DashboardPageProps) {
  const isTe = language === 'te';

  const stats = useMemo(() => {
    const total = hazards.length;
    const critical = hazards.filter(
      (h) => h.status !== 'fixed' && (h.severity === 'critical' || h.severity === 'high'),
    ).length;
    const pending = hazards.filter((h) => h.status === 'pending').length;
    const fixed = hazards.filter((h) => h.status === 'fixed').length;
    const waterPotholes = hazards.filter(
      (h) => h.type === 'water_pothole' && h.status !== 'fixed',
    ).length;
    const speedBreakers = hazards.filter(
      (h) => h.type === 'speed_breaker' && h.status !== 'fixed',
    ).length;
    return { total, critical, pending, fixed, waterPotholes, speedBreakers };
  }, [hazards]);

  const areaStats = useMemo(() => {
    const bucket: Record<string, { area: string; active: number; fixed: number; riskScore: number }> = {};
    for (const h of hazards) {
      if (!bucket[h.area]) {
        bucket[h.area] = { area: h.area, active: 0, fixed: 0, riskScore: 0 };
      }
      if (h.status === 'fixed') {
        bucket[h.area].fixed += 1;
      } else {
        bucket[h.area].active += 1;
        const weight =
          h.severity === 'critical' ? 4 : h.severity === 'high' ? 3 : h.severity === 'medium' ? 2 : 1;
        bucket[h.area].riskScore += weight + (h.type === 'water_pothole' ? 1 : 0);
      }
    }
    return Object.values(bucket).sort((a, b) => b.riskScore - a.riskScore);
  }, [hazards]);

  const dangerZones = areaStats.filter((z) => z.active > 0).slice(0, 5);
  const recentHazards = hazards.slice(0, 5);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
        <div className="h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Pilot Welcome Strip (only when database has no records yet) */}
      {hazards.length === 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="max-w-xl">
            <h2 className="text-lg font-semibold text-slate-900">
              {isTe
                ? 'రాజమహేంద్రవరం పైలట్ రోడ్ సేఫ్టీ డేటాను ప్రారంభించండి'
                : 'Initialize Rajamahendravaram Pilot Dataset'}
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              {isTe
                ? 'లైవ్ మ్యాప్, వాయిస్ అలర్ట్ రైడ్ సిమ్యులేషన్, మరియు అనలిటిక్స్ పరీక్షించడానికి 9 నమూనా రోడ్ హజార్డ్ రికార్డులను లోడ్ చేయండి లేదా మీ మొదటి నివేదికను జోడించండి.'
                : 'Load 9 realistic road hazard reports across Danavaipeta, Morampudi, Kotipalli, and Kambala Cheruvu to explore the live map, voice alerts, and danger zone analytics—or submit your first field report.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {isSignedIn ? (
              <button
                type="button"
                onClick={onSeedPilotData}
                disabled={seeding}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Database className="w-4 h-4" />
                {seeding ? 'Loading Pilot Data...' : 'Load Pilot Data (9 Hazards)'}
              </button>
            ) : (
              <button
                type="button"
                onClick={onRequestSignIn}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
              >
                Sign in to Seed or Report
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('report')}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer whitespace-nowrap"
            >
              <PlusCircle className="w-4 h-4" />
              Report Issue
            </button>
          </div>
        </div>
      )}

      {/* Primary KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">
            {isTe ? 'మొత్తం నివేదికలు' : 'Total Reports'}
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-semibold text-slate-900 font-mono tabular-nums">
              {stats.total}
            </span>
            <span className="text-xs text-slate-500">
              {stats.speedBreakers} speed breakers · {stats.waterPotholes} water-filled
            </span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">
            {isTe ? 'తీవ్ర ప్రమాద ప్రాంతాలు' : 'Critical & High Hazards'}
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-semibold text-red-600 font-mono tabular-nums">
              {stats.critical}
            </span>
            <span className="text-xs text-slate-500">Active rider alerts</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">
            {isTe ? 'పెండింగ్ వెరిఫికేషన్' : 'Pending Reports'}
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-semibold text-amber-600 font-mono tabular-nums">
              {stats.pending}
            </span>
            <span className="text-xs text-slate-500">Awaiting 5-user confirm</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">
            {isTe ? 'రిపేర్ చేసినవి' : 'Fixed Potholes & Roads'}
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-semibold text-emerald-600 font-mono tabular-nums">
              {stats.fixed}
            </span>
            <span className="text-xs text-slate-500">Alerts deactivated</span>
          </div>
        </div>
      </div>

      {/* Main Two-Column Grid: Area Chart + Danger Zone Watchlist */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {isTe ? 'ప్రాంతాల వారీగా రోడ్ ప్రమాదాలు' : 'Area-Wise Road Hazards'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Active vs. fixed reports across Rajamahendravaram corridors
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className="text-xs font-medium text-slate-700 hover:text-slate-900 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            >
              Full Analytics
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {areaStats.length === 0 ? (
            <div className="flex-1 min-h-[240px] flex items-center justify-center text-sm text-slate-500">
              No area data yet. Load pilot hazards or submit a road report.
            </div>
          ) : (
            <div className="flex-1 min-h-[260px] w-full">
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={areaStats.slice(0, 7)} margin={{ top: 8, right: 8, left: -16, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="area"
                    tick={{ fontSize: 11, fill: '#475569' }}
                    axisLine={{ stroke: '#cbd5e1' }}
                    tickLine={false}
                    interval={0}
                    angle={-15}
                    textAnchor="end"
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: '#475569' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      border: 'none',
                      borderRadius: '8px',
                      color: '#f8fafc',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="active" name="Active Hazards" fill="#dc2626" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="fixed" name="Fixed" fill="#16a34a" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {isTe ? 'ప్రమాదకర ప్రాంతాల అంచనా' : 'Predicted Danger Zones'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Ranked by unfixed hazard density and water-filled severity
              </p>
            </div>
            <ShieldAlert className="w-4 h-4 text-red-600 shrink-0" />
          </div>

          {dangerZones.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8 text-sm text-slate-500">
              <CheckCircle2 className="w-6 h-6 text-emerald-600 mb-2" />
              No active danger zones detected.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 flex-1">
              {dangerZones.map((zone, idx) => (
                <div
                  key={zone.area}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 truncate">
                      {idx + 1}. {zone.area}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                      {zone.active} active · {zone.fixed} fixed
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-medium text-red-700">
                      {zone.riskScore >= 6 ? 'High Risk' : zone.riskScore >= 3 ? 'Elevated' : 'Monitor'}
                    </div>
                    <div className="text-xs font-mono text-slate-500 tabular-nums">
                      Index {zone.riskScore}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => onNavigate('map')}
            className="mt-4 w-full py-2.5 px-4 text-sm font-medium text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            <MapPin className="w-4 h-4" />
            {isTe ? 'లైవ్ మ్యాప్ & వాయిస్ అలర్ట్ తెరవండి' : 'Open Live Hazard Map & Ride Sim'}
          </button>
        </div>
      </div>

      {/* Recent Hazard Reports Feed */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {isTe ? 'ఇటీవలి రోడ్ నివేదికలు' : 'Recent Road Reports'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Personal vehicle numbers and reporter emails are hidden from public feeds
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('reports')}
            className="text-xs font-medium text-slate-700 hover:text-slate-900 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
          >
            View All Reports
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {recentHazards.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No hazard reports recorded yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {recentHazards.map((hazard) => {
              const meta = HAZARD_META[hazard.type];
              return (
                <div
                  key={hazard.id}
                  onClick={() => onSelectHazardOnMap(hazard.id)}
                  className="px-5 py-3.5 flex items-center gap-4 hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <SafeImage
                    src={hazard.photoUrl}
                    alt={hazard.title}
                    fallbackLabel={meta.label}
                    className="w-16 h-12 rounded-lg object-cover shrink-0 border border-slate-200"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-slate-900 truncate">
                      {hazard.title}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5 truncate">
                      <span style={{ color: meta.color }} className="font-medium">
                        {isTe ? meta.labelTe : meta.label}
                      </span>
                      <span aria-hidden="true" className="mx-1.5">·</span>
                      <span>{hazard.area}</span>
                      <span aria-hidden="true" className="mx-1.5">·</span>
                      <span>{SEVERITY_LABEL[hazard.severity]}</span>
                    </div>
                  </div>
                  <div className="text-right shrink-0 hidden sm:block">
                    <div className="text-xs font-medium text-slate-800">
                      {STATUS_LABEL[hazard.status]}
                    </div>
                    <div className="text-xs font-mono text-slate-500 tabular-nums mt-0.5">
                      {hazard.verificationCount}/5 reports
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
