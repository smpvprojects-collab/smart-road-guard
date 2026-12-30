import { useMemo } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { HAZARD_META, HazardReport, HazardType } from '../types';

interface AnalyticsPageProps {
  hazards: HazardReport[];
}

export function AnalyticsPage({ hazards }: AnalyticsPageProps) {
  const byType = useMemo(() => {
    const counts: Record<HazardType, number> = {
      pothole: 0,
      water_pothole: 0,
      speed_breaker: 0,
      road_damage: 0,
    };
    for (const h of hazards) {
      counts[h.type] += 1;
    }
    return (Object.keys(counts) as HazardType[]).map((type) => ({
      name: HAZARD_META[type].label,
      value: counts[type],
      color: HAZARD_META[type].color,
    }));
  }, [hazards]);

  const byArea = useMemo(() => {
    const map: Record<
      string,
      {
        area: string;
        total: number;
        active: number;
        fixed: number;
        critical: number;
        water: number;
        riskIndex: number;
      }
    > = {};
    for (const h of hazards) {
      if (!map[h.area]) {
        map[h.area] = {
          area: h.area,
          total: 0,
          active: 0,
          fixed: 0,
          critical: 0,
          water: 0,
          riskIndex: 0,
        };
      }
      const row = map[h.area];
      row.total += 1;
      if (h.status === 'fixed') {
        row.fixed += 1;
      } else {
        row.active += 1;
        if (h.severity === 'critical' || h.severity === 'high') row.critical += 1;
        if (h.type === 'water_pothole') row.water += 1;
        const w =
          h.severity === 'critical' ? 4 : h.severity === 'high' ? 3 : h.severity === 'medium' ? 2 : 1;
        row.riskIndex += w + (h.type === 'water_pothole' ? 1 : 0);
      }
    }
    return Object.values(map).sort((a, b) => b.riskIndex - a.riskIndex);
  }, [hazards]);

  const highConfidenceCount = hazards.filter((h) => h.verificationCount >= 5).length;
  const aiCount = hazards.filter((h) => h.source === 'ai_camera').length;
  const resolutionRate =
    hazards.length > 0
      ? Math.round((hazards.filter((h) => h.status === 'fixed').length / hazards.length) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {/* Top Analytical Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Resolution Rate</div>
          <div className="text-3xl font-semibold text-slate-900 font-mono tabular-nums mt-1.5">
            {resolutionRate}%
          </div>
          <div className="text-xs text-slate-500 mt-1">Share of hazards marked fixed</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">High-Confidence Hazards</div>
          <div className="text-3xl font-semibold text-slate-900 font-mono tabular-nums mt-1.5">
            {highConfidenceCount}
          </div>
          <div className="text-xs text-slate-500 mt-1">Verified by 5+ community reports</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">AI-Detected Issues</div>
          <div className="text-3xl font-semibold text-slate-900 font-mono tabular-nums mt-1.5">
            {aiCount}
          </div>
          <div className="text-xs text-slate-500 mt-1">Flagged via camera image analysis</div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-base font-semibold text-slate-900">Hazards by Area</h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">
            Comparing active safety risk against completed road repairs
          </p>
          {byArea.length === 0 ? (
            <div className="h-[280px] flex items-center justify-center text-sm text-slate-500">
              No analytics records yet.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={byArea} margin={{ top: 8, right: 8, left: -16, bottom: 28 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="area"
                  tick={{ fontSize: 11, fill: '#475569' }}
                  interval={0}
                  angle={-20}
                  textAnchor="end"
                  tickLine={false}
                />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    border: 'none',
                    borderRadius: '8px',
                    color: '#f8fafc',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="active" name="Active" fill="#dc2626" radius={[4, 4, 0, 0]} />
                <Bar dataKey="fixed" name="Fixed" fill="#16a34a" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
          <h2 className="text-base font-semibold text-slate-900">Category Distribution</h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-2">
            Breakdown of road defect types reported
          </p>
          {hazards.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-sm text-slate-500">
              No hazard categories to display.
            </div>
          ) : (
            <>
              <div className="flex-1 min-h-[210px]">
                <ResponsiveContainer width="100%" height={210}>
                  <PieChart>
                    <Pie
                      data={byType.filter((d) => d.value > 0)}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={82}
                      paddingAngle={2}
                    >
                      {byType
                        .filter((d) => d.value > 0)
                        .map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs pt-2 border-t border-slate-100">
                {byType.map((entry) => (
                  <div key={entry.name} className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-slate-600 truncate">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: entry.color }}
                      />
                      {entry.name}
                    </span>
                    <span className="font-mono text-slate-900 tabular-nums">{entry.value}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Danger Zone Prediction Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">Danger Zone Priority Table</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Municipal repair prioritization derived from active critical potholes and water-logging risk
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-3 px-5">Area</th>
                <th className="py-3 px-4 text-right">Active</th>
                <th className="py-3 px-4 text-right">High / Critical</th>
                <th className="py-3 px-4 text-right">Water-Filled</th>
                <th className="py-3 px-4 text-right">Fixed</th>
                <th className="py-3 px-5">Recommended Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {byArea.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500 text-sm">
                    No area statistics available yet.
                  </td>
                </tr>
              ) : (
                byArea.map((row) => (
                  <tr key={row.area} className="hover:bg-slate-50">
                    <td className="py-3 px-5 font-medium text-slate-900">{row.area}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                      {row.active}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-red-600">
                      {row.critical}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-blue-600">
                      {row.water}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-600">
                      {row.fixed}
                    </td>
                    <td className="py-3 px-5 text-xs text-slate-600">
                      {row.riskIndex >= 6
                        ? 'Dispatch urgent patching & drainage check'
                        : row.riskIndex >= 3
                          ? 'Schedule maintenance inspection'
                          : row.active > 0
                            ? 'Monitor community confirmations'
                            : 'Maintained · No active alerts'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
