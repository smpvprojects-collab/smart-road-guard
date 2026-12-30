import { useMemo, useState } from 'react';
import { CheckCircle2, Trash2, ThumbsUp, ShieldCheck } from 'lucide-react';
import { HAZARD_META, HazardReport, HazardStatus, SEVERITY_LABEL } from '../types';
import { SafeImage } from './SafeImage';

interface ManageIssuesPageProps {
  hazards: HazardReport[];
  isSignedIn: boolean;
  isAdmin: boolean;
  onRequestSignIn: () => void;
  onVerifyHazard: (hazard: HazardReport) => Promise<void>;
  onUpdateStatus: (hazard: HazardReport, status: HazardStatus) => Promise<void>;
  onDeleteHazard: (hazard: HazardReport) => Promise<void>;
}

export function ManageIssuesPage({
  hazards,
  isSignedIn,
  isAdmin,
  onRequestSignIn,
  onVerifyHazard,
  onUpdateStatus,
  onDeleteHazard,
}: ManageIssuesPageProps) {
  const [tab, setTab] = useState<HazardStatus>('pending');

  const counts = useMemo(
    () => ({
      pending: hazards.filter((h) => h.status === 'pending').length,
      verified: hazards.filter((h) => h.status === 'verified').length,
      fixed: hazards.filter((h) => h.status === 'fixed').length,
    }),
    [hazards],
  );

  const items = useMemo(() => hazards.filter((h) => h.status === tab), [hazards, tab]);

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {([
            ['pending', `Pending (${counts.pending})`],
            ['verified', `Verified (${counts.verified})`],
            ['fixed', `Fixed (${counts.fixed})`],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                tab === key
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="text-xs text-slate-500">
          {isAdmin
            ? 'Administrator access: full status moderation enabled.'
            : 'Community access: verify active hazards (5 confirmations auto-verify).'}
        </div>
      </div>

      {!isSignedIn && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between gap-4 text-sm text-slate-700">
          <span>Sign in to confirm road hazards or moderate issue status.</span>
          <button
            type="button"
            onClick={onRequestSignIn}
            className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            Sign in with Google
          </button>
        </div>
      )}

      {items.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          No {tab} road issues right now.
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {items.map((hazard) => {
            const meta = HAZARD_META[hazard.type];
            const progress = Math.min(100, Math.round((hazard.verificationCount / 5) * 100));
            return (
              <div
                key={hazard.id}
                className="p-4 flex flex-col lg:flex-row lg:items-center gap-4"
              >
                <SafeImage
                  src={hazard.photoUrl}
                  alt={hazard.title}
                  fallbackLabel={meta.label}
                  className="w-24 h-16 rounded-lg object-cover border border-slate-200 shrink-0"
                />

                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-slate-900 truncate">
                    {hazard.title}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    <span style={{ color: meta.color }} className="font-medium">
                      {meta.label}
                    </span>
                    <span aria-hidden="true" className="mx-1.5">·</span>
                    <span>{hazard.area}</span>
                    <span aria-hidden="true" className="mx-1.5">·</span>
                    <span>{SEVERITY_LABEL[hazard.severity]}</span>
                  </div>
                  <div className="mt-2 flex items-center gap-3 max-w-xs">
                    <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full ${
                          hazard.status === 'fixed' ? 'bg-emerald-600' : 'bg-slate-900'
                        }`}
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                    <span className="text-xs font-mono text-slate-600 tabular-nums whitespace-nowrap">
                      {hazard.verificationCount}/5 reports
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {isSignedIn && hazard.status !== 'fixed' && (
                    <button
                      type="button"
                      onClick={() => {
                        void onVerifyHazard(hazard);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      <ThumbsUp className="w-3.5 h-3.5" />
                      Verify (+1)
                    </button>
                  )}

                  {isAdmin && hazard.status === 'pending' && (
                    <button
                      type="button"
                      onClick={() => {
                        void onUpdateStatus(hazard, 'verified');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Approve Verified
                    </button>
                  )}

                  {isAdmin && hazard.status !== 'fixed' && (
                    <button
                      type="button"
                      onClick={() => {
                        void onUpdateStatus(hazard, 'fixed');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Mark Fixed
                    </button>
                  )}

                  {isAdmin && hazard.status === 'fixed' && (
                    <button
                      type="button"
                      onClick={() => {
                        void onUpdateStatus(hazard, 'verified');
                      }}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      Re-open
                    </button>
                  )}

                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        void onDeleteHazard(hazard);
                      }}
                      aria-label={`Delete ${hazard.title}`}
                      className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
