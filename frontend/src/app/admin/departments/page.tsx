"use client";

import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { Users, Building2, CheckCircle, XCircle, Plus, Loader2 } from "lucide-react";
import api from "@/lib/api";

const DEPARTMENTS = ["roads", "water", "electricity", "sanitation", "parks", "other"];

export default function DepartmentsPage() {
  const [deptStats, setDeptStats] = useState<any[]>([]);
  const [deptUsers, setDeptUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", password: "", department: "roads" });
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [analyticsRes, usersRes] = await Promise.all([
        api.get("/admin/analytics"),
        api.get("/admin/department-users"),
      ]);
      setDeptStats(analyticsRes.data?.analytics?.departmentPerformance || []);
      setDeptUsers(usersRes.data?.users || []);
    } catch (err: any) {
      setFeedback({
        type: "error",
        text: err.response?.data?.message || "Failed to load department data.",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreateDeptUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      await api.post("/admin/department-users", form);
      setFeedback({ type: "success", text: `Department account created for ${form.email}.` });
      setForm({ name: "", email: "", password: "", department: "roads" });
      setShowForm(false);
      await loadData();
    } catch (err: any) {
      setFeedback({
        type: "error",
        text: err.response?.data?.message || "Failed to create department user.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleApproval = async (id: string, approvalStatus: "approved" | "rejected") => {
    setFeedback(null);
    try {
      await api.patch(`/admin/department-users/${id}/approval`, { approvalStatus });
      setFeedback({ type: "success", text: `Department account ${approvalStatus}.` });
      await loadData();
    } catch (err: any) {
      setFeedback({
        type: "error",
        text: err.response?.data?.message || "Failed to update approval status.",
      });
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-foreground flex items-center gap-2">
            <Users className="text-primary" size={32} />
            Department Management
          </h1>
          <p className="text-foreground/60 mt-1">
            Live department workloads and administrator-controlled department account provisioning.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((s) => !s)}
          className="px-4 py-2.5 bg-primary text-white font-semibold rounded-xl text-sm hover:bg-primary/90 transition-all flex items-center gap-2 self-start"
        >
          <Plus size={18} /> Add Department Account
        </button>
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

      {showForm && (
        <form
          onSubmit={handleCreateDeptUser}
          className="glass p-6 rounded-2xl border border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end"
        >
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">Official Name</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm"
              placeholder="e.g. Roads Officer"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">Email</label>
            <input
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm"
              placeholder="officer@city.gov"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">Password (8+ chars, letter &amp; number)</label>
            <input
              type="password"
              required
              minLength={8}
              value={form.password}
              onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">Department</label>
            <select
              value={form.department}
              onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm capitalize"
            >
              {DEPARTMENTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 bg-primary text-white font-semibold rounded-lg text-sm hover:bg-primary/90 disabled:opacity-50"
          >
            {submitting ? "Creating..." : "Create Account"}
          </button>
        </form>
      )}

      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="glass p-6 space-y-8">
        <div>
          <h2 className="text-xl font-bold text-foreground mb-4">Department Issue Workload (Live)</h2>
          {loading ? (
            <div className="py-8 flex justify-center">
              <Loader2 className="animate-spin text-primary" />
            </div>
          ) : deptStats.length === 0 ? (
            <p className="text-sm text-slate-500">No complaints recorded yet.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {deptStats.map((dep) => (
                <div key={dep.department} className="p-5 border border-slate-200 bg-white/70 rounded-xl">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-11 h-11 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
                      <Building2 size={22} />
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-900 capitalize">{dep.department}</h3>
                      <span className="text-xs text-slate-500">Resolution rate: {dep.resolutionRate}%</span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-sm">
                    <span className="text-slate-600">Total / Resolved:</span>
                    <span className="font-bold text-slate-900">
                      {dep.total} / {dep.resolved}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div>
          <h2 className="text-xl font-bold text-foreground mb-4">Department Accounts &amp; Approvals</h2>
          {loading ? (
            <div className="py-8 flex justify-center">
              <Loader2 className="animate-spin text-primary" />
            </div>
          ) : deptUsers.length === 0 ? (
            <p className="text-sm text-slate-500">No department accounts found.</p>
          ) : (
            <div className="space-y-3">
              {deptUsers.map((u) => (
                <div
                  key={u._id}
                  className="p-4 rounded-xl border border-slate-200 bg-white/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900">{u.name}</span>
                      <span className="text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-700 capitalize">
                        {u.department || "unassigned"}
                      </span>
                      <span
                        className={`text-xs font-bold px-2 py-0.5 rounded capitalize ${
                          u.approvalStatus === "approved"
                            ? "bg-green-100 text-green-700"
                            : u.approvalStatus === "rejected"
                              ? "bg-red-100 text-red-700"
                              : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {u.approvalStatus || "approved"}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">{u.email}</p>
                  </div>
                  <div className="flex gap-2">
                    {u.approvalStatus !== "approved" && (
                      <button
                        type="button"
                        onClick={() => handleApproval(u._id, "approved")}
                        className="px-3 py-1.5 rounded-lg bg-green-600 text-white text-xs font-semibold hover:bg-green-700 flex items-center gap-1"
                      >
                        <CheckCircle size={14} /> Approve
                      </button>
                    )}
                    {u.approvalStatus !== "rejected" && (
                      <button
                        type="button"
                        onClick={() => handleApproval(u._id, "rejected")}
                        className="px-3 py-1.5 rounded-lg bg-red-50 text-red-700 border border-red-200 text-xs font-semibold hover:bg-red-100 flex items-center gap-1"
                      >
                        <XCircle size={14} /> Reject
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}
