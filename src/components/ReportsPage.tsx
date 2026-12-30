import { useMemo, useState } from 'react';
import { MapPin, Search } from 'lucide-react';
import {
  AppLanguage,
  HAZARD_META,
  HazardReport,
  HazardStatus,
  HazardType,
  SEVERITY_LABEL,
  STATUS_LABEL,
} from '../types';
import { SafeImage } from './SafeImage';

interface ReportsPageProps {
  hazards: HazardReport[];
  language: AppLanguage;
  onViewOnMap: (hazardId: string) => void;
}

export function ReportsPage({ hazards, language, onViewOnMap }: ReportsPageProps) {
  const isTe = language === 'te';
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | HazardType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | HazardStatus>('all');
  const [selected, setSelected] = useState<HazardReport | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return hazards.filter((h) => {
      if (typeFilter !== 'all' && h.type !== typeFilter) return false;
      if (statusFilter !== 'all' && h.status !== statusFilter) return false;
      if (
        q &&
        !h.title.toLowerCase().includes(q) &&
        !h.area.toLowerCase().includes(q) &&
        !h.roadName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [hazards, search, typeFilter, statusFilter]);

  return (
    <div className="space-y-4">
      {/* Search & Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by road name, area, or hazard title..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'all' | HazardType)}
            className="px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-700"
          >
            <option value="all">All Types</option>
            <option value="pothole">Dangerous Pothole</option>
            <option value="water_pothole">Water-Filled Pothole</option>
            <option value="speed_breaker">Speed Breaker</option>
            <option value="road_damage">Road Damage</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | HazardStatus)}
            className="px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-700"
          >
            <option value="all">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="verified">Verified</option>
            <option value="fixed">Fixed</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Data Table */}
        <div className={`${selected ? 'xl:col-span-8' : 'xl:col-span-12'} bg-white border border-slate-200 rounded-xl overflow-hidden`}>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Hazard</th>
                  <th className="py-3 px-4">Area</th>
                  <th className="py-3 px-4">Severity</th>
                  <th className="py-3 px-4">GPS</th>
                  <th className="py-3 px-4 text-right">Confirmations</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500 text-sm">
                      No matching road reports found.
                    </td>
                  </tr>
                ) : (
                  filtered.map((h) => {
                    const meta = HAZARD_META[h.type];
                    return (
                      <tr
                        key={h.id}
                        onClick={() => setSelected(h)}
                        className={`hover:bg-slate-50 transition-colors cursor-pointer ${
                          selected?.id === h.id ? 'bg-slate-50' : ''
                        }`}
                      >
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3 min-w-[200px]">
                            <SafeImage
                              src={h.photoUrl}
                              alt={h.title}
                              fallbackLabel={meta.label}
                              className="w-12 h-9 rounded object-cover border border-slate-200 shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="font-medium text-slate-900 truncate max-w-[240px]">
                                {h.title}
                              </div>
                              <div className="text-xs mt-0.5" style={{ color: meta.color }}>
                                {isTe ? meta.labelTe : meta.label}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-700 whitespace-nowrap">{h.area}</td>
                        <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                          {SEVERITY_LABEL[h.severity]}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                          {h.lat.toFixed(4)}, {h.lng.toFixed(4)}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-slate-700 text-right tabular-nums whitespace-nowrap">
                          {h.verificationCount}/5
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap text-xs font-medium text-slate-800">
                          {STATUS_LABEL[h.status]}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Selected Report Inspector */}
        {selected && (
          <div className="xl:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-3.5">
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 leading-snug">
                {selected.title}
              </h3>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer shrink-0"
              >
                Close
              </button>
            </div>

            <SafeImage
              src={selected.photoUrl}
              alt={selected.title}
              fallbackLabel={HAZARD_META[selected.type].label}
              className="w-full h-44 rounded-lg object-cover border border-slate-200"
            />

            <div className="text-xs text-slate-600 leading-relaxed">
              {selected.description || 'No additional description provided.'}
            </div>

            <dl className="divide-y divide-slate-100 text-xs">
              <div className="py-2 flex justify-between gap-2">
                <dt className="text-slate-500">Type</dt>
                <dd className="font-medium text-slate-900">
                  {HAZARD_META[selected.type].label}
                </dd>
              </div>
              <div className="py-2 flex justify-between gap-2">
                <dt className="text-slate-500">Location</dt>
                <dd className="font-medium text-slate-900 text-right">
                  {selected.roadName}, {selected.area}
                </dd>
              </div>
              <div className="py-2 flex justify-between gap-2">
                <dt className="text-slate-500">Coordinates</dt>
                <dd className="font-mono text-slate-800 tabular-nums">
                  {selected.lat.toFixed(6)}, {selected.lng.toFixed(6)}
                </dd>
              </div>
              <div className="py-2 flex justify-between gap-2">
                <dt className="text-slate-500">Detection Source</dt>
                <dd className="font-medium text-slate-900">
                  {selected.source === 'ai_camera'
                    ? `AI Camera (${selected.aiConfidence}%)`
                    : selected.source === 'sensor_demo'
                      ? 'Sensor Demo'
                      : 'Manual Report'}
                </dd>
              </div>
              <div className="py-2 flex justify-between gap-2">
                <dt className="text-slate-500">Reported</dt>
                <dd className="font-mono text-slate-700 tabular-nums">
                  {selected.createdAt ? selected.createdAt.toLocaleString() : 'Just now'}
                </dd>
              </div>
              <div className="py-2 flex justify-between gap-2">
                <dt className="text-slate-500">Submitted By</dt>
                <dd className="text-slate-700">{selected.reporterLabel}</dd>
              </div>
            </dl>

            <button
              type="button"
              onClick={() => onViewOnMap(selected.id)}
              className="w-full py-2 px-3 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <MapPin className="w-3.5 h-3.5" />
              Locate on Live Map
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
