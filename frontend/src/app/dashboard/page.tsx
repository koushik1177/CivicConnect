"use client";

import { motion } from "framer-motion";
import { AlertCircle, CheckCircle, Clock, Search, PlusCircle, X, Globe, History } from "lucide-react";
import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import api from "@/lib/api";
import API_URL from "@/config/api";
import { useAuthStore } from "@/stores/authStore";
import { TRANSLATIONS, getSavedLanguage, saveLanguage, type Language } from "@/lib/i18n";

export default function UserDashboard() {
  const [issues, setIssues] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const user = useAuthStore((state) => state.user);
  const [points, setPoints] = useState(0);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [lang, setLang] = useState<Language>("en");

  const [selectedIssue, setSelectedIssue] = useState<any | null>(null);
  const [timelineLogs, setTimelineLogs] = useState<any[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);

  useEffect(() => {
    setLang(getSavedLanguage());
  }, []);

  const t = TRANSLATIONS[lang];

  const handleLanguageChange = (next: Language) => {
    setLang(next);
    saveLanguage(next);
  };

  useEffect(() => {
    const fetchIssuesAndUser = async () => {
      setLoading(true);
      setError("");
      try {
        const [issuesRes, userRes] = await Promise.all([
          api.get("/issues"),
          api.get("/auth/me"),
        ]);
        const fetchedIssues = issuesRes.data.issues || issuesRes.data;
        setIssues(Array.isArray(fetchedIssues) ? fetchedIssues : []);
        setPoints(userRes.data.points || 0);
      } catch (err: any) {
        setError(err.response?.data?.message || "Failed to load your complaints.");
      } finally {
        setLoading(false);
      }
    };
    if (user?.id) fetchIssuesAndUser();
  }, [user]);

  const openTimeline = async (issue: any) => {
    setSelectedIssue(issue);
    setLogsLoading(true);
    try {
      const res = await api.get(`/issues/${issue._id}/logs`);
      setTimelineLogs(res.data.logs || []);
    } catch {
      setTimelineLogs([]);
    } finally {
      setLogsLoading(false);
    }
  };

  const filteredIssues = useMemo(() => {
    const q = search.trim().toLowerCase();
    return issues.filter((item) => {
      if (statusFilter && item.status !== statusFilter) return false;
      if (categoryFilter && item.category !== categoryFilter) return false;
      if (q) {
        const matchTitle = String(item.title || "").toLowerCase().includes(q);
        const matchAddr = String(item.location?.address || "").toLowerCase().includes(q);
        const matchId = String(item._id || "").toLowerCase().includes(q);
        if (!matchTitle && !matchAddr && !matchId) return false;
      }
      return true;
    });
  }, [issues, search, statusFilter, categoryFilter]);

  const stats = [
    {
      label: t.totalReports,
      value: issues.length,
      icon: <AlertCircle size={24} className="text-blue-500" />,
    },
    {
      label: t.pendingReports,
      value: issues.filter((i) => i.status === "pending" || i.status === "in_progress").length,
      icon: <Clock size={24} className="text-yellow-500" />,
    },
    {
      label: t.resolvedReports,
      value: issues.filter((i) => i.status === "resolved").length,
      icon: <CheckCircle size={24} className="text-green-500" />,
    },
  ];

  const resolveMediaUrl = (url: string) => {
    if (!url) return "";
    if (url.startsWith("http")) return url;
    return `${API_URL}${url}`;
  };

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-foreground">{t.dashboardTitle}</h1>
          <p className="text-foreground/60 mt-1">{t.dashboardSubtitle}</p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-1.5 bg-white/80 border border-slate-200 rounded-xl px-3 py-1.5">
            <Globe size={16} className="text-slate-500" />
            <label htmlFor="lang-select" className="sr-only">Language</label>
            <select
              id="lang-select"
              value={lang}
              onChange={(e) => handleLanguageChange(e.target.value as Language)}
              className="bg-transparent text-xs font-semibold text-slate-700 outline-none cursor-pointer"
            >
              <option value="en">English</option>
              <option value="te">తెలుగు (Telugu)</option>
              <option value="hi">हिन्दी (Hindi)</option>
            </select>
          </div>
          <Link
            href="/dashboard/report"
            className="px-4 py-2 bg-primary text-white text-sm font-semibold rounded-xl hover:bg-primary/90 flex items-center gap-2 shadow-sm"
          >
            <PlusCircle size={16} /> {t.reportNew}
          </Link>
        </div>
      </header>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-semibold">
          {error}
        </div>
      )}

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass p-6 flex flex-col justify-between border-2 border-primary/20 bg-gradient-to-br from-blue-50/50 to-purple-50/50 relative overflow-hidden"
        >
          <div>
            <p className="text-secondary text-sm font-bold uppercase tracking-wider">Civic Points</p>
            <h3 className="text-4xl font-extrabold text-slate-800 mt-2">{loading ? "-" : points}</h3>
          </div>
          <div className="mt-4 w-full bg-slate-200 h-2 rounded-full overflow-hidden">
            <div
              className="bg-gradient-to-r from-blue-500 to-purple-600 h-full"
              style={{ width: `${Math.min(100, (points / 500) * 100)}%` }}
            ></div>
          </div>
        </motion.div>

        {stats.map((stat, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.08 }}
            className="glass p-6 flex items-center justify-between border border-slate-200"
          >
            <div>
              <p className="text-slate-500 text-sm font-bold uppercase tracking-wider">{stat.label}</p>
              <h3 className="text-3xl font-extrabold text-slate-800 mt-1">{loading ? "-" : stat.value}</h3>
            </div>
            <div className="p-4 bg-slate-100 rounded-full shadow-inner">{stat.icon}</div>
          </motion.div>
        ))}
      </div>

      {/* Search & Filters + Reports List */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="glass p-6 space-y-5"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <h2 className="text-xl font-bold text-foreground">{t.recentReports}</h2>
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.searchPlaceholder}
                aria-label={t.searchPlaceholder}
                className="pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-sm w-full sm:w-60"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label={t.allStatuses}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
            >
              <option value="">{t.allStatuses}</option>
              <option value="pending">Pending</option>
              <option value="in_progress">In Progress</option>
              <option value="resolved">Resolved</option>
              <option value="rejected">Rejected</option>
            </select>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label={t.allCategories}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm capitalize"
            >
              <option value="">{t.allCategories}</option>
              <option value="roads">Roads</option>
              <option value="water">Water</option>
              <option value="electricity">Electricity</option>
              <option value="sanitation">Sanitation</option>
              <option value="parks">Parks</option>
              <option value="other">Other</option>
            </select>
          </div>
        </div>

        <div className="space-y-4">
          {loading ? (
            <div className="opacity-60 text-center py-8">{t.loading}</div>
          ) : filteredIssues.length === 0 ? (
            <div className="opacity-70 text-center py-10">{t.noReports}</div>
          ) : (
            filteredIssues.map((item) => (
              <div
                key={item._id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 bg-white/70 rounded-xl border border-slate-200 hover:bg-white transition-colors"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="font-bold text-slate-900">{item.title}</h4>
                    <span className="text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-700 capitalize">
                      {item.category}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    {item.location?.address} • {new Date(item.createdAt).toLocaleDateString()}
                  </p>
                </div>
                <div className="flex items-center gap-3 self-end sm:self-center">
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-semibold capitalize ${
                      item.status === "resolved"
                        ? "bg-green-100 text-green-700"
                        : item.status === "rejected"
                          ? "bg-red-100 text-red-700"
                          : item.status === "in_progress"
                            ? "bg-blue-100 text-blue-700"
                            : "bg-yellow-100 text-yellow-800"
                    }`}
                  >
                    {String(item.status || "pending").replace("_", " ")}
                  </span>
                  <button
                    type="button"
                    onClick={() => openTimeline(item)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1"
                  >
                    <History size={14} /> {t.viewTimeline}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </motion.div>

      {/* Progress Timeline & Evidence Modal */}
      {selectedIssue && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.timelineTitle}
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[85vh] overflow-y-auto p-6 space-y-5 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-xl font-bold text-slate-900">{selectedIssue.title}</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  ID: #CVC-{selectedIssue._id.slice(-6).toUpperCase()} • {selectedIssue.location?.address}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close timeline"
                onClick={() => setSelectedIssue(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
              >
                <X size={20} />
              </button>
            </div>

            <p className="text-sm text-slate-700">{selectedIssue.description}</p>

            {Array.isArray(selectedIssue.images) && selectedIssue.images.length > 0 && (
              <div>
                <h4 className="text-xs font-bold uppercase text-slate-500 mb-2">Submitted Evidence</h4>
                <div className="grid grid-cols-2 gap-3">
                  {selectedIssue.images.map((img: string, idx: number) => (
                    <img
                      key={idx}
                      src={resolveMediaUrl(img)}
                      alt={`Complaint evidence ${idx + 1}`}
                      className="w-full h-36 object-cover rounded-xl border border-slate-200"
                    />
                  ))}
                </div>
              </div>
            )}

            {Array.isArray(selectedIssue.proof) && selectedIssue.proof.length > 0 && (
              <div>
                <h4 className="text-xs font-bold uppercase text-green-700 mb-2">Resolution Proof</h4>
                <div className="grid grid-cols-2 gap-3">
                  {selectedIssue.proof.map((p: any, idx: number) => (
                    <img
                      key={idx}
                      src={resolveMediaUrl(p.path)}
                      alt={`Resolution proof ${idx + 1}`}
                      className="w-full h-36 object-cover rounded-xl border border-green-200"
                    />
                  ))}
                </div>
              </div>
            )}

            <div>
              <h4 className="text-xs font-bold uppercase text-slate-500 mb-3">{t.timelineTitle}</h4>
              {logsLoading ? (
                <p className="text-sm text-slate-500">Loading timeline...</p>
              ) : timelineLogs.length === 0 ? (
                <p className="text-sm text-slate-500">
                  Current status: <strong className="capitalize">{selectedIssue.status}</strong>
                </p>
              ) : (
                <ol className="space-y-3 border-l-2 border-primary/30 pl-4">
                  {timelineLogs.map((log) => (
                    <li key={log._id} className="text-sm">
                      <p className="font-semibold text-slate-800">{log.action.replace(/_/g, " ")}</p>
                      {log.remarks && <p className="text-xs text-slate-600">{log.remarks}</p>}
                      <p className="text-[11px] text-slate-400">
                        {new Date(log.createdAt).toLocaleString()}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
