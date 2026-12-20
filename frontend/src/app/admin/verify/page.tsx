"use client";

import { motion } from "framer-motion";
import { useState, useEffect } from "react";
import { CheckCircle, XCircle, CopyCheck, Sparkles, AlertTriangle } from "lucide-react";
import api from "@/lib/api";

const CATEGORIES = ["roads", "water", "electricity", "sanitation", "parks", "other"];
const PRIORITIES = ["low", "medium", "high"];

export default function VerifyIssues() {
  const [issues, setIssues] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [edits, setEdits] = useState<Record<string, { category: string; priority: string; reviewNote: string }>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    fetchPendingIssues();
  }, []);

  const fetchPendingIssues = async () => {
    setLoading(true);
    try {
      const response = await api.get("/admin/issues", {
        params: { verificationStatus: "pending", limit: 100 },
      });
      const fetchedIssues = response.data.issues || [];
      const pending = Array.isArray(fetchedIssues)
        ? fetchedIssues.filter((i: any) => i.status !== "rejected")
        : [];
      setIssues(pending);

      const initialEdits: Record<string, { category: string; priority: string; reviewNote: string }> = {};
      for (const item of pending) {
        initialEdits[item._id] = {
          category: item.category || "other",
          priority: item.priority || "medium",
          reviewNote: "",
        };
      }
      setEdits(initialEdits);
    } catch (error: any) {
      console.error("Fetch Error:", error.response?.data || error.message);
    } finally {
      setLoading(false);
    }
  };

  const updateEdit = (id: string, field: "category" | "priority" | "reviewNote", value: string) => {
    setEdits((prev) => ({
      ...prev,
      [id]: {
        ...(prev[id] || { category: "other", priority: "medium", reviewNote: "" }),
        [field]: value,
      },
    }));
  };

  const handleApprove = async (item: any) => {
    setBusyId(item._id);
    setFeedback(null);
    const edit = edits[item._id] || {
      category: item.category,
      priority: item.priority,
      reviewNote: "",
    };
    try {
      await api.post("/admin/approve", {
        issueId: item._id,
        category: edit.category,
        priority: edit.priority,
        department: edit.category,
        reviewNote: edit.reviewNote,
      });
      setFeedback({ type: "success", text: `Approved "${item.title}" (${edit.category}, ${edit.priority} priority).` });
      await fetchPendingIssues();
    } catch (e: any) {
      setFeedback({ type: "error", text: e.response?.data?.message || "Failed to approve issue." });
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (item: any) => {
    setBusyId(item._id);
    setFeedback(null);
    const edit = edits[item._id];
    try {
      await api.post("/admin/reject", {
        issueId: item._id,
        reason: edit?.reviewNote || "Rejected during administrator verification",
      });
      setFeedback({ type: "success", text: `Rejected "${item.title}".` });
      await fetchPendingIssues();
    } catch (e: any) {
      setFeedback({ type: "error", text: e.response?.data?.message || "Failed to reject issue." });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      <header>
        <h1 className="text-3xl font-bold text-foreground flex items-center gap-2">
          <CopyCheck className="text-primary" size={32} />
          Verify &amp; Review AI Suggestions
        </h1>
        <p className="text-foreground/60 mt-1">
          Review citizen complaints, verify or override AI-suggested category &amp; priority, and approve or reject before department assignment.
        </p>
      </header>

      {feedback && (
        <div
          className={`p-4 rounded-xl border text-sm font-semibold ${
            feedback.type === "success"
              ? "bg-green-50 border-green-200 text-green-800"
              : "bg-red-50 border-red-200 text-red-700"
          }`}
        >
          {feedback.text}
        </div>
      )}

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass p-6 min-h-[400px]"
      >
        {loading ? (
          <div className="text-center py-10 opacity-50 flex flex-col items-center gap-2">
            <div className="w-8 h-8 rounded-full border-4 border-primary border-t-transparent animate-spin"></div>
            Loading pending issues...
          </div>
        ) : issues.length === 0 ? (
          <div className="text-center py-20 flex flex-col items-center justify-center opacity-70">
            <CheckCircle className="text-green-500 mb-4" size={48} />
            <h3 className="text-xl font-bold">All Caught Up!</h3>
            <p>There are no pending issues that require verification.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5">
            {issues.map((item) => {
              const edit = edits[item._id] || {
                category: item.category,
                priority: item.priority,
                reviewNote: "",
              };
              const ai = item.aiAnalysis;
              return (
                <div
                  key={item._id}
                  className="p-5 bg-white/70 rounded-2xl border border-slate-200 flex flex-col gap-4 shadow-sm"
                >
                  <div className="flex flex-col md:flex-row justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-mono bg-slate-100 px-2 py-0.5 rounded text-slate-700">
                          #SYS-{item._id.slice(-4).toUpperCase()}
                        </span>
                        <span className="text-xs font-bold bg-yellow-500/20 text-yellow-700 px-2 py-0.5 rounded uppercase">
                          {item.priority} PRIORITY
                        </span>
                        {ai?.uncertain && (
                          <span className="text-xs font-bold bg-amber-100 text-amber-800 px-2 py-0.5 rounded flex items-center gap-1">
                            <AlertTriangle size={12} /> AI Uncertain — Human Review Needed
                          </span>
                        )}
                      </div>
                      <h4 className="font-bold text-lg text-slate-900">{item.title}</h4>
                      <p className="text-sm text-slate-600">{item.description}</p>
                      <p className="text-xs text-slate-500">Location: {item.location?.address}</p>
                    </div>
                  </div>

                  {ai && (
                    <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 text-xs text-blue-900 space-y-1">
                      <div className="font-bold flex items-center gap-1.5">
                        <Sparkles size={14} className="text-blue-600" />
                        AI Advisory Analysis
                        {typeof ai.confidence === "number" && (
                          <span className="ml-1 font-normal text-blue-700">
                            (Confidence: {Math.round(ai.confidence * 100)}%)
                          </span>
                        )}
                      </div>
                      {ai.explanation && <p>{ai.explanation}</p>}
                      <p className="text-blue-700">
                        Suggested: <strong className="capitalize">{ai.suggestedCategory || item.category}</strong> •{" "}
                        <strong className="capitalize">{ai.suggestedPriority || item.priority}</strong> priority
                      </p>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">
                        Category (Human Override)
                      </label>
                      <select
                        value={edit.category}
                        onChange={(e) => updateEdit(item._id, "category", e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm capitalize"
                      >
                        {CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">
                        Priority (Human Override)
                      </label>
                      <select
                        value={edit.priority}
                        onChange={(e) => updateEdit(item._id, "priority", e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm capitalize"
                      >
                        {PRIORITIES.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">
                        Review Note / Rejection Reason
                      </label>
                      <input
                        type="text"
                        value={edit.reviewNote}
                        onChange={(e) => updateEdit(item._id, "reviewNote", e.target.value)}
                        placeholder="Optional note..."
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap justify-end gap-3">
                    <button
                      type="button"
                      disabled={busyId === item._id}
                      onClick={() => handleReject(item)}
                      className="px-4 py-2 bg-red-50 text-red-700 border border-red-200 font-semibold rounded-lg hover:bg-red-100 transition-colors flex items-center gap-2 text-sm disabled:opacity-50"
                    >
                      <XCircle size={16} /> Reject
                    </button>
                    <button
                      type="button"
                      disabled={busyId === item._id}
                      onClick={() => handleApprove(item)}
                      className="px-5 py-2 bg-primary text-white font-semibold rounded-lg hover:bg-primary/90 transition-colors flex items-center gap-2 text-sm disabled:opacity-50"
                    >
                      <CheckCircle size={16} /> Approve &amp; Save Review
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </motion.div>
    </div>
  );
}
