"use client";

import { useCallback, useEffect, useState } from "react";
import { BarChart3, CheckCircle, Clock, AlertCircle, MapPin, Filter, Loader2, TrendingUp, Building2 } from "lucide-react";
import api from "@/lib/api";

const CATEGORIES = ["", "roads", "water", "electricity", "sanitation", "parks", "other"];

export default function CivicIntelligencePage() {
  const [analytics, setAnalytics] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filters, setFilters] = useState({
    startDate: "",
    endDate: "",
    category: "",
    department: "",
  });

  const fetchAnalytics = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params: Record<string, string> = {};
      if (filters.startDate) params.startDate = filters.startDate;
      if (filters.endDate) params.endDate = filters.endDate;
      if (filters.category) params.category = filters.category;
      if (filters.department) params.department = filters.department;

      const res = await api.get("/admin/analytics", { params });
      setAnalytics(res.data.analytics);
    } catch (err: any) {
      setError(err.response?.data?.message || "Failed to load civic analytics.");
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  const summary = analytics?.summary || {
    total: 0,
    resolved: 0,
    pending: 0,
    in_progress: 0,
    rejected: 0,
    avgResolutionHours: null,
  };
  const trends = analytics?.trendsOverTime || [];
  const maxTrend = Math.max(1, ...trends.map((t: any) => t.total || 0));
  const topCategories = analytics?.topCategories || [];
  const maxCat = Math.max(1, ...topCategories.map((c: any) => c.count || 0));
  const deptPerf = analytics?.departmentPerformance || [];
  const hotspots = analytics?.hotspots || [];

  return (
    <div className="max-w-7xl mx-auto space-y-8">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-foreground flex items-center gap-2">
            <BarChart3 className="text-primary" size={32} />
            Civic Intelligence Dashboard
          </h1>
          <p className="text-foreground/60 mt-1">
            Live operational analytics computed directly from verified database records.
          </p>
        </div>
      </header>

      {/* Filters */}
      <section className="glass p-4 rounded-2xl border border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
        <div>
          <label className="block text-xs font-bold text-slate-600 mb-1">Start Date</label>
          <input
            type="date"
            value={filters.startDate}
            onChange={(e) => setFilters((f) => ({ ...f, startDate: e.target.value }))}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-600 mb-1">End Date</label>
          <input
            type="date"
            value={filters.endDate}
            onChange={(e) => setFilters((f) => ({ ...f, endDate: e.target.value }))}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-600 mb-1">Category</label>
          <select
            value={filters.category}
            onChange={(e) => setFilters((f) => ({ ...f, category: e.target.value }))}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm capitalize"
          >
            <option value="">All Categories</option>
            {CATEGORIES.filter(Boolean).map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-600 mb-1">Department</label>
          <select
            value={filters.department}
            onChange={(e) => setFilters((f) => ({ ...f, department: e.target.value }))}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm capitalize"
          >
            <option value="">All Departments</option>
            {CATEGORIES.filter(Boolean).map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          onClick={() => setFilters({ startDate: "", endDate: "", category: "", department: "" })}
          className="px-4 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-sm font-semibold flex items-center justify-center gap-2"
        >
          <Filter size={15} /> Reset Filters
        </button>
      </section>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 font-medium">
          {error}
        </div>
      )}

      {loading ? (
        <div className="glass p-16 flex flex-col items-center justify-center gap-3">
          <Loader2 className="animate-spin text-primary" size={32} />
          <p className="text-slate-600 font-medium">Aggregating live database records...</p>
        </div>
      ) : (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="glass p-5 rounded-2xl border border-slate-200">
              <p className="text-xs font-bold uppercase text-slate-500">Total Complaints</p>
              <p className="text-3xl font-extrabold text-slate-900 mt-1">{summary.total}</p>
            </div>
            <div className="glass p-5 rounded-2xl border border-slate-200">
              <p className="text-xs font-bold uppercase text-green-600 flex items-center gap-1">
                <CheckCircle size={14} /> Resolved
              </p>
              <p className="text-3xl font-extrabold text-green-700 mt-1">{summary.resolved}</p>
            </div>
            <div className="glass p-5 rounded-2xl border border-slate-200">
              <p className="text-xs font-bold uppercase text-amber-600 flex items-center gap-1">
                <AlertCircle size={14} /> Pending
              </p>
              <p className="text-3xl font-extrabold text-amber-700 mt-1">{summary.pending}</p>
            </div>
            <div className="glass p-5 rounded-2xl border border-slate-200">
              <p className="text-xs font-bold uppercase text-blue-600 flex items-center gap-1">
                <Clock size={14} /> In Progress
              </p>
              <p className="text-3xl font-extrabold text-blue-700 mt-1">{summary.in_progress}</p>
            </div>
            <div className="glass p-5 rounded-2xl border border-slate-200">
              <p className="text-xs font-bold uppercase text-purple-600">Avg Resolution Time</p>
              <p className="text-3xl font-extrabold text-purple-700 mt-1">
                {summary.avgResolutionHours !== null ? `${summary.avgResolutionHours}h` : "N/A"}
              </p>
            </div>
          </div>

          {/* Trends & Top Categories */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="glass p-6 rounded-2xl border border-slate-200">
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2 mb-4">
                <TrendingUp size={20} className="text-primary" /> Complaint Trends Over Time
              </h2>
              {trends.length === 0 ? (
                <p className="text-sm text-slate-500 py-8 text-center">No complaint records match the selected filters.</p>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {trends.map((t: any) => (
                    <div key={t.date} className="flex items-center gap-3 text-xs">
                      <span className="w-24 font-mono text-slate-600 shrink-0">{t.date}</span>
                      <div className="flex-1 bg-slate-100 h-5 rounded-full overflow-hidden flex">
                        <div
                          className="bg-primary h-full transition-all"
                          style={{ width: `${Math.round((t.total / maxTrend) * 100)}%` }}
                          title={`Total: ${t.total}, Resolved: ${t.resolved}`}
                        />
                      </div>
                      <span className="w-20 text-right font-semibold text-slate-700 shrink-0">
                        {t.total} ({t.resolved} res)
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="glass p-6 rounded-2xl border border-slate-200">
              <h2 className="text-lg font-bold text-slate-900 mb-4">Most Frequently Reported Categories</h2>
              {topCategories.length === 0 ? (
                <p className="text-sm text-slate-500 py-8 text-center">No category data available.</p>
              ) : (
                <div className="space-y-3">
                  {topCategories.map((c: any) => (
                    <div key={c.category} className="space-y-1">
                      <div className="flex justify-between text-sm font-semibold">
                        <span className="capitalize text-slate-800">{c.category}</span>
                        <span className="text-slate-600">{c.count}</span>
                      </div>
                      <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                        <div
                          className="bg-gradient-to-r from-blue-500 to-purple-600 h-full rounded-full"
                          style={{ width: `${Math.round((c.count / maxCat) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Department-wise Performance */}
          <div className="glass p-6 rounded-2xl border border-slate-200">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2 mb-4">
              <Building2 size={20} className="text-primary" /> Department-Wise Performance
            </h2>
            {deptPerf.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">No department performance records found.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs uppercase text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-3 pr-4">Department</th>
                      <th className="py-3 px-3">Total</th>
                      <th className="py-3 px-3">Pending</th>
                      <th className="py-3 px-3">In Progress</th>
                      <th className="py-3 px-3">Resolved</th>
                      <th className="py-3 px-3">Resolution Rate</th>
                      <th className="py-3 pl-3">Avg Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {deptPerf.map((d: any) => (
                      <tr key={d.department} className="hover:bg-slate-50/70">
                        <td className="py-3 pr-4 font-bold capitalize text-slate-800">{d.department}</td>
                        <td className="py-3 px-3">{d.total}</td>
                        <td className="py-3 px-3 text-amber-700">{d.pending}</td>
                        <td className="py-3 px-3 text-blue-700">{d.in_progress}</td>
                        <td className="py-3 px-3 text-green-700 font-semibold">{d.resolved}</td>
                        <td className="py-3 px-3 font-semibold">{d.resolutionRate}%</td>
                        <td className="py-3 pl-3 text-slate-600">
                          {d.avgResolutionHours !== null ? `${d.avgResolutionHours}h` : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Geographic Hotspots */}
          <div className="glass p-6 rounded-2xl border border-slate-200">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2 mb-4">
              <MapPin size={20} className="text-red-500" /> Geographic Complaint Hotspots
            </h2>
            {hotspots.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">No geotagged complaints match the selected filters.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {hotspots.map((h: any, idx: number) => (
                  <div key={idx} className="p-4 rounded-xl bg-white/80 border border-slate-200 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-mono text-slate-500">
                        {h.lat}, {h.lng}
                      </span>
                      <span className="text-xs font-bold bg-red-100 text-red-700 px-2 py-0.5 rounded-full">
                        {h.count} Reports ({h.unresolvedCount} open)
                      </span>
                    </div>
                    <p className="font-semibold text-slate-800 text-sm line-clamp-1">{h.sampleAddress}</p>
                    <p className="text-xs text-slate-500 capitalize">
                      Categories: {(h.categories || []).join(", ")}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
