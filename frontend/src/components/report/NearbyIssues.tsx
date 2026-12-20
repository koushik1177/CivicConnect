"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { MapPin, ThumbsUp, Map, AlertCircle, Loader2, CheckCircle, Users, Sparkles } from "lucide-react";
import api from "@/lib/api";

interface NearbyIssuesProps {
  lat: number;
  lng: number;
  category: string;
  title?: string;
  description?: string;
  objectsDetected?: string[];
  imageHashes?: string[];
  onReposted: () => void;
}

export default function NearbyIssues({
  lat,
  lng,
  category,
  title = "",
  description = "",
  objectsDetected = [],
  imageHashes = [],
  onReposted,
}: NearbyIssuesProps) {
  const [issues, setIssues] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [submittingIds, setSubmittingIds] = useState<Record<string, boolean>>({});
  const [confirmingIds, setConfirmingIds] = useState<Record<string, boolean>>({});
  const [confirmedIds, setConfirmedIds] = useState<Set<string>>(new Set());
  const [actionError, setActionError] = useState("");

  useEffect(() => {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    setLoading(true);
    setActionError("");

    const fetchDuplicates = async () => {
      try {
        const response = await api.post("/issues/check-duplicates", {
          title,
          description,
          category: category.toLowerCase(),
          lat,
          lng,
          radiusKm: 3,
          objects_detected: objectsDetected,
          imageHashes,
        });

        const matches = response.data.matches || [];
        if (Array.isArray(matches)) {
          setIssues(matches);
        } else {
          setIssues([]);
        }
      } catch (err: any) {
        console.error("Duplicate scan error:", err.response?.data || err.message);
        setIssues([]);
      } finally {
        setLoading(false);
      }
    };

    fetchDuplicates();
  }, [lat, lng, category, title, description, objectsDetected, imageHashes]);

  const handleSupport = async (id: string) => {
    setActionError("");
    setSubmittingIds((prev) => ({ ...prev, [id]: true }));
    try {
      const res = await api.post(`/issues/${id}/vote`);
      if (res.status >= 200 && res.status < 300) {
        onReposted();
      } else {
        setActionError(res.data?.message || "Failed to upvote issue.");
      }
    } catch (err: any) {
      setActionError(err.response?.data?.message || "Error processing support vote.");
    } finally {
      setSubmittingIds((prev) => ({ ...prev, [id]: false }));
    }
  };

  const handleConfirm = async (id: string) => {
    setActionError("");
    setConfirmingIds((prev) => ({ ...prev, [id]: true }));
    try {
      const res = await api.post(`/confirmations/${id}/confirm`, {
        confidence: 5,
      });
      if (res.status >= 200 && res.status < 300) {
        setConfirmedIds((prev) => {
          const nextSet = new Set(prev);
          nextSet.add(id);
          return nextSet;
        });
      } else {
        setActionError(res.data?.message || "Failed to confirm issue.");
      }
    } catch (err: any) {
      setActionError(err.response?.data?.message || "Error processing confirmation.");
    } finally {
      setConfirmingIds((prev) => ({ ...prev, [id]: false }));
    }
  };

  const getPriorityColor = (priority: string) => {
    const p = String(priority || "").toLowerCase();
    if (p === "high" || p === "urgent") return "bg-red-100 text-red-700 border-red-200";
    if (p === "medium") return "bg-yellow-100 text-yellow-700 border-yellow-200";
    return "bg-green-100 text-green-700 border-green-200";
  };

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  return (
    <div className="w-full">
      <div className="flex items-center gap-2 mb-4">
        <Map className="text-secondary" />
        <h3 className="text-lg font-bold text-slate-800">Potential Duplicate &amp; Nearby Reports</h3>
      </div>

      {actionError && (
        <div className="mb-3 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-medium">
          {actionError}
        </div>
      )}

      {loading ? (
        <div className="flex items-center gap-3 p-6 glass rounded-2xl bg-slate-50 border border-slate-200 justify-center">
          <Loader2 className="animate-spin text-primary" />
          <span className="font-semibold text-slate-600">
            Checking nearby unresolved complaints and text/image similarity...
          </span>
        </div>
      ) : issues.length === 0 ? (
        <div className="flex items-start gap-3 p-6 glass rounded-2xl bg-blue-50 border border-blue-200 shadow-inner">
          <AlertCircle className="text-blue-500 shrink-0" />
          <div>
            <span className="font-bold text-blue-800 block">No similar unresolved reports found within 3km.</span>
            <span className="text-sm font-medium text-blue-600">
              You can proceed to submit this as a new civic complaint.
            </span>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="text-sm font-medium text-slate-600 mb-1">
            We found potentially similar unresolved issues. If one matches your problem, you can upvote or confirm it instead of creating a duplicate—or continue below if your issue is different.
          </p>
          {issues.map((issue) => (
            <motion.div
              key={issue._id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex flex-col sm:flex-row items-start sm:items-center justify-between p-4 glass rounded-2xl bg-white border border-slate-200 shadow-sm gap-4 hover:shadow-md transition-shadow"
            >
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <h4 className="font-bold text-slate-800 text-lg">{issue.title}</h4>
                  {typeof issue.score === "number" && (
                    <span className="bg-amber-100 text-amber-800 text-[11px] font-bold px-2 py-0.5 rounded border border-amber-200 flex items-center gap-1">
                      <Sparkles size={11} /> {Math.round(issue.score * 100)}% Match
                    </span>
                  )}
                </div>

                {issue.description && (
                  <p className="text-xs text-slate-600 line-clamp-2 mb-2">{issue.description}</p>
                )}

                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold mb-2">
                  <span className={`px-2 py-0.5 rounded border uppercase ${getPriorityColor(issue.priority)}`}>
                    {issue.priority || "medium"} Priority
                  </span>
                  <span className="text-slate-600 bg-slate-100 px-2 py-0.5 rounded capitalize">
                    {issue.category}
                  </span>
                  <span className="text-slate-600 flex items-center gap-1">
                    <ThumbsUp size={12} /> {issue.votesCount ?? (Array.isArray(issue.votes) ? issue.votes.length : 0)} Votes
                  </span>
                  {typeof issue.distanceKm === "number" && (
                    <span className="text-slate-600 flex items-center gap-1">
                      <MapPin size={12} />{" "}
                      {issue.distanceKm < 1
                        ? `${Math.round(issue.distanceKm * 1000)}m away`
                        : `${issue.distanceKm.toFixed(2)}km away`}
                    </span>
                  )}
                </div>

                {Array.isArray(issue.reasons) && issue.reasons.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-1">
                    {issue.reasons.map((reason: string, idx: number) => (
                      <span
                        key={idx}
                        className="text-[11px] bg-blue-50 text-blue-700 border border-blue-100 px-2 py-0.5 rounded-full"
                      >
                        {reason}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto shrink-0">
                <button
                  type="button"
                  onClick={() => handleSupport(issue._id)}
                  disabled={submittingIds[issue._id]}
                  className="flex-1 sm:flex-none px-4 py-2 bg-gradient-to-r from-blue-500 to-purple-600 text-white font-bold text-sm rounded-xl hover:shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-70"
                >
                  {submittingIds[issue._id] ? (
                    <Loader2 size={16} className="animate-spin" />
                  ) : (
                    <>
                      <ThumbsUp size={16} /> Support
                    </>
                  )}
                </button>

                {!confirmedIds.has(issue._id) ? (
                  <button
                    type="button"
                    onClick={() => handleConfirm(issue._id)}
                    disabled={confirmingIds[issue._id]}
                    className="flex-1 sm:flex-none px-4 py-2 bg-green-600 text-white font-bold text-sm rounded-xl hover:bg-green-700 transition-all flex items-center justify-center gap-2 disabled:opacity-70"
                  >
                    {confirmingIds[issue._id] ? (
                      <Loader2 size={16} className="animate-spin" />
                    ) : (
                      <>
                        <Users size={16} /> Confirm
                      </>
                    )}
                  </button>
                ) : (
                  <div className="flex-1 sm:flex-none px-4 py-2 bg-green-100 text-green-700 font-bold text-sm rounded-xl flex items-center justify-center gap-2">
                    <CheckCircle size={16} /> Confirmed
                  </div>
                )}
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}
