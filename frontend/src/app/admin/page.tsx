"use client";

import { motion } from "framer-motion";
import { useCallback, useEffect, useState, startTransition } from "react";
import { useRouter } from "next/navigation";
import { analyticsApi, returnsApi, ReturnCase } from "@/lib/api";
import { BrandMark } from "@/components/BrandMark";

const STATUS_MAP: Record<string, { label: string; cls: string; icon: string }> = {
  processing:   { label: "Processing",   cls: "status-processing", icon: "⟳" },
  approved:     { label: "Approved",     cls: "status-approved",   icon: "✓" },
  rejected:     { label: "Rejected",     cls: "status-rejected",   icon: "✗" },
  escalated:    { label: "Escalated",    cls: "status-escalated",  icon: "⚡" },
  exchange:     { label: "Exchange",     cls: "status-exchange",   icon: "↔" },
  under_review: { label: "Under Review", cls: "status-escalated",  icon: "🔍" },
};

const NAV = [
  { id: "overview",  icon: "📊", label: "Overview" },
  { id: "cases",     icon: "📋", label: "All Cases" },
  { id: "escalated", icon: "🚨", label: "Escalated" },
  { id: "policies",  icon: "📜", label: "Policies" },
];

export default function AdminDashboard() {
  const router = useRouter();
  const [nav, setNav] = useState("overview");
  const [user, setUser] = useState<any>(null);
  const [analytics, setAnalytics] = useState<any>(null);
  const [cases, setCases] = useState<ReturnCase[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState("");
  const [selectedCase, setSelectedCase] = useState<ReturnCase | null>(null);
  const [deciding, setDeciding] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [analyticsRes, casesRes] = await Promise.all([
        analyticsApi.summary(),
        returnsApi.list(),
      ]);
      setAnalytics(analyticsRes.data);
      setCases(casesRes.data.cases || []);
    } catch {
      router.push("/");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    const stored = localStorage.getItem("user");
    if (!stored) {
      router.push("/");
      return;
    }
    startTransition(() => {
      setUser(JSON.parse(stored));
    });
    queueMicrotask(() => {
      void fetchData();
    });
  }, [router, fetchData]);

  const handleDecision = async (caseId: string, decision: string, reason?: string) => {
    setDeciding(true);
    try {
      await returnsApi.decide(caseId, {
        decision,
        reason: reason ?? `Manual ${decision} by admin`,
      });
      setSelectedCase(null);
      await fetchData();
    } catch {}
    finally { setDeciding(false); }
  };

  const filteredCases = filterStatus
    ? cases.filter(c => c.status === filterStatus)
    : nav === "escalated"
    ? cases.filter(c => c.status === "escalated")
    : cases;

  const statCards = analytics ? [
    { label: "Total Cases", value: analytics.total_cases, icon: "📦", change: "+12%", up: true, color: "violet" },
    { label: "Auto-Resolved", value: `${(analytics.auto_resolution_rate * 100).toFixed(0)}%`, icon: "🤖", change: "+3%", up: true, color: "blue" },
    { label: "Avg Confidence", value: `${(analytics.average_confidence * 100).toFixed(0)}%`, icon: "🎯", change: "+1%", up: true, color: "emerald" },
    { label: "Total Refunded", value: `$${analytics.total_refund_amount?.toFixed(0) ?? "0"}`, icon: "💰", change: "", up: true, color: "amber" },
  ] : [];

  const logout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    router.push("/");
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center relative z-10">
        <div className="text-center">
          <div className="spinner w-10 h-10 mx-auto mb-4" style={{ borderWidth: 3 }} />
          <p className="text-slate-500 text-sm">Loading dashboard…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen relative z-10 flex">
      {/* Sidebar */}
      <aside className="w-60 flex-shrink-0 glass border-r border-white/5 flex flex-col py-6">
        <div className="px-5 mb-8">
          <div className="flex items-center gap-2 mb-1">
            <BrandMark size={28} className="rounded-md" />
            <span className="font-bold text-sm">ARES Admin</span>
          </div>
          <p className="text-xs text-slate-500 ml-9">v2.0.0</p>
        </div>

        <nav className="px-3 flex-1 space-y-1">
          {NAV.map(item => (
            <button key={item.id} onClick={() => setNav(item.id)}
              className={`nav-item w-full text-left ${nav === item.id ? "active" : ""}`}>
              <span>{item.icon}</span>
              <span>{item.label}</span>
              {item.id === "escalated" && analytics?.by_status?.escalated > 0 && (
                <span className="ml-auto text-xs bg-amber-500/20 text-amber-400 px-2 py-0.5 rounded-full font-semibold">
                  {analytics.by_status.escalated}
                </span>
              )}
            </button>
          ))}
        </nav>

        <div className="px-3 mt-auto">
          <div className="px-3 py-3 rounded-xl bg-white/3 border border-white/5 mb-3">
            <div className="text-xs text-slate-300 font-medium">{user?.username}</div>
            <div className="text-xs text-slate-500">{user?.role}</div>
          </div>
          <button onClick={logout} className="nav-item w-full text-left text-red-500/70 hover:text-red-400">
            <span>🚪</span><span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 overflow-auto">
        {/* Top bar */}
        <div className="px-8 py-5 glass border-b border-white/5 flex items-center justify-between sticky top-0 z-20">
          <div>
            <h1 className="text-lg font-bold text-slate-100">
              {nav === "overview" ? "Dashboard Overview" :
               nav === "cases" ? "All Return Cases" :
               nav === "escalated" ? "Escalated Cases" : "Policy Management"}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">Welcome back, {user?.username}</p>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={fetchData} className="btn-secondary py-2 px-4 text-xs">
              ↻ Refresh
            </button>
            <button onClick={() => router.push("/portal")}
              className="btn-primary py-2 px-4 text-xs">
              + New Case
            </button>
          </div>
        </div>

        <div className="p-8">

          {/* OVERVIEW */}
          {nav === "overview" && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              {/* Stat cards */}
              <div className="grid grid-cols-2 xl:grid-cols-4 gap-4 mb-8">
                {statCards.map((s, i) => (
                  <motion.div key={s.label} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.08 }} className="stat-card">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-2xl">{s.icon}</span>
                      {s.change && (
                        <span className={`text-xs font-semibold ${s.up ? "stat-up" : "stat-down"}`}>
                          {s.up ? "▲" : "▼"} {s.change}
                        </span>
                      )}
                    </div>
                    <div className="stat-value gradient-text">{s.value}</div>
                    <div className="stat-label">{s.label}</div>
                  </motion.div>
                ))}
              </div>

              {/* Status breakdown */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="card p-6">
                  <h3 className="text-sm font-semibold text-slate-300 mb-4">Cases by Status</h3>
                  <div className="space-y-3">
                    {Object.entries(analytics?.by_status || {}).map(([status, count]: any) => {
                      const s = STATUS_MAP[status] || { label: status, cls: "status-processing", icon: "?" };
                      const pct = (count / Math.max(analytics.total_cases, 1)) * 100;
                      return (
                        <div key={status}>
                          <div className="flex items-center justify-between mb-1">
                            <span className={`status-badge ${s.cls}`}>{s.icon} {s.label}</span>
                            <span className="text-sm font-semibold text-slate-300">{count}</span>
                          </div>
                          <div className="progress-bar h-1.5">
                            <div className="progress-fill" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="card p-6">
                  <h3 className="text-sm font-semibold text-slate-300 mb-4">Cases by Reason</h3>
                  <div className="space-y-3">
                    {Object.entries(analytics?.by_reason || {}).map(([reason, count]: any) => {
                      const pct = (count / Math.max(analytics.total_cases, 1)) * 100;
                      return (
                        <div key={reason}>
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-xs text-slate-400 capitalize">{reason.replace(/_/g, " ")}</span>
                            <span className="text-sm font-semibold text-slate-300">{count}</span>
                          </div>
                          <div className="progress-bar h-1.5">
                            <div className="h-full rounded-full bg-gradient-to-r from-blue-600 to-cyan-500"
                              style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {/* CASES TABLE */}
          {(nav === "cases" || nav === "escalated") && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              {/* Filters */}
              <div className="flex items-center gap-2 mb-6 flex-wrap">
                {["", "processing", "approved", "rejected", "escalated", "under_review"].map(s => (
                  <button key={s} onClick={() => setFilterStatus(s)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                      filterStatus === s
                        ? "bg-violet-600 text-white"
                        : "bg-white/5 text-slate-400 hover:bg-white/8"
                    }`}>
                    {s || "All"}
                  </button>
                ))}
                <span className="ml-auto text-xs text-slate-500">{filteredCases.length} cases</span>
              </div>

              {/* Table */}
              {filteredCases.length === 0 ? (
                <div className="card p-12 text-center">
                  <div className="text-4xl mb-3">📭</div>
                  <p className="text-slate-500">No cases found. Submit a return from the customer portal.</p>
                </div>
              ) : (
                <div className="card overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Case ID</th>
                          <th>Order</th>
                          <th>Customer</th>
                          <th>Reason</th>
                          <th>Status</th>
                          <th>Confidence</th>
                          <th>Submitted</th>
                          <th>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredCases.map(c => {
                          const s = STATUS_MAP[c.status] || STATUS_MAP.processing;
                          return (
                            <tr key={c.case_id}>
                              <td><code className="text-violet-300 text-xs font-mono">{c.case_id}</code></td>
                              <td className="text-slate-300 text-xs">{c.order_number}</td>
                              <td>
                                <div className="text-xs text-slate-200">{c.customer_name}</div>
                                <div className="text-xs text-slate-500">{c.customer_email}</div>
                              </td>
                              <td className="text-xs text-slate-400 capitalize">{c.reason?.replace(/_/g, " ")}</td>
                              <td><span className={`status-badge ${s.cls}`}>{s.icon} {s.label}</span></td>
                              <td>
                                <div className="flex items-center gap-2">
                                  <div className="progress-bar w-16 h-1.5">
                                    <div className="progress-fill" style={{ width: `${(c.confidence_score ?? 0) * 100}%` }} />
                                  </div>
                                  <span className="text-xs text-slate-400">
                                    {((c.confidence_score ?? 0) * 100).toFixed(0)}%
                                  </span>
                                </div>
                              </td>
                              <td className="text-xs text-slate-500">
                                {new Date(c.submitted_at).toLocaleDateString()}
                              </td>
                              <td>
                                <button onClick={() => setSelectedCase(c)}
                                  className="text-xs text-violet-400 hover:text-violet-300 font-medium transition-colors">
                                  Review →
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </motion.div>
          )}

          {/* POLICIES */}
          {nav === "policies" && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <div className="grid gap-4">
                {[
                  { title: "Damaged Item Policy", cat: "damaged", emoji: "💥", threshold: "75%", maxAuto: "$500", days: 30 },
                  { title: "Wrong Item Policy", cat: "wrong_item", emoji: "📦", threshold: "90%", maxAuto: "$1,000", days: 30 },
                  { title: "Change of Mind Policy", cat: "changed_mind", emoji: "↩️", threshold: "95%", maxAuto: "$50", days: 14 },
                  { title: "Defective Item Policy", cat: "defective", emoji: "⚠️", threshold: "80%", maxAuto: "$750", days: 30 },
                ].map((p, i) => (
                  <motion.div key={p.cat} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.07 }} className="card p-6 flex items-start gap-5">
                    <div className="text-3xl">{p.emoji}</div>
                    <div className="flex-1">
                      <h3 className="font-semibold text-slate-200 mb-1">{p.title}</h3>
                      <p className="text-xs text-slate-500 mb-3">Category: <span className="text-slate-400 capitalize">{p.cat.replace(/_/g, " ")}</span></p>
                      <div className="grid grid-cols-3 gap-3">
                        <div className="text-center p-2 rounded-lg bg-white/3">
                          <div className="text-sm font-bold text-violet-300">{p.threshold}</div>
                          <div className="text-xs text-slate-500 mt-0.5">Auto Threshold</div>
                        </div>
                        <div className="text-center p-2 rounded-lg bg-white/3">
                          <div className="text-sm font-bold text-emerald-300">{p.maxAuto}</div>
                          <div className="text-xs text-slate-500 mt-0.5">Max Auto Refund</div>
                        </div>
                        <div className="text-center p-2 rounded-lg bg-white/3">
                          <div className="text-sm font-bold text-blue-300">{p.days}d</div>
                          <div className="text-xs text-slate-500 mt-0.5">Return Window</div>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                ))}
              </div>
            </motion.div>
          )}
        </div>
      </main>

      {/* Case Review Slide-over */}
      {selectedCase && (
        <div className="fixed inset-0 z-50 flex">
          <div className="flex-1 bg-black/60 backdrop-blur-sm" onClick={() => setSelectedCase(null)} />
          <motion.aside
            initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }}
            transition={{ type: "spring", damping: 25, stiffness: 200 }}
            className="w-full max-w-lg glass border-l border-white/8 flex flex-col"
          >
            <div className="px-6 py-5 border-b border-white/5 flex items-center justify-between">
              <h2 className="font-bold text-slate-100">Case Review</h2>
              <button onClick={() => setSelectedCase(null)} className="text-slate-500 hover:text-slate-300 text-lg">✕</button>
            </div>

            <div className="flex-1 overflow-auto p-6 space-y-5">
              <div className="card p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <code className="text-violet-300 font-mono text-sm">{selectedCase.case_id}</code>
                  <span className={`status-badge ${STATUS_MAP[selectedCase.status]?.cls || "status-processing"}`}>
                    {STATUS_MAP[selectedCase.status]?.label || selectedCase.status}
                  </span>
                </div>
                {[
                  ["Order", selectedCase.order_number],
                  ["Customer", selectedCase.customer_name],
                  ["Email", selectedCase.customer_email],
                  ["Reason", selectedCase.reason?.replace(/_/g, " ")],
                  ["Confidence", `${((selectedCase.confidence_score ?? 0) * 100).toFixed(1)}%`],
                  ["Value", selectedCase.item_value ? `$${selectedCase.item_value}` : "—"],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between text-sm">
                    <span className="text-slate-500">{k}</span>
                    <span className="text-slate-200 capitalize">{v}</span>
                  </div>
                ))}
              </div>

              {selectedCase.description && (
                <div className="card p-5">
                  <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Description</h4>
                  <p className="text-sm text-slate-300 leading-relaxed">{selectedCase.description}</p>
                </div>
              )}

              {selectedCase.timeline && selectedCase.timeline.length > 0 && (
                <div className="card p-5">
                  <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-4">Timeline</h4>
                  <div className="space-y-4">
                    {selectedCase.timeline.map((t, i) => (
                      <div key={i} className="timeline-item">
                        <div className="timeline-dot" />
                        <div>
                          <div className="text-xs font-medium text-slate-200">{t.event}</div>
                          <div className="text-xs text-slate-500 mt-0.5">{t.agent} · {new Date(t.timestamp).toLocaleString()}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Human review + decisions */}
            {(() => {
              const s = selectedCase.status;
              const canQueueHuman =
                s !== "under_review" &&
                ["processing", "escalated", "approved", "rejected", "exchange"].includes(s);
              const canFinalize =
                s === "escalated" || s === "processing" || s === "under_review";
              if (!canQueueHuman && !canFinalize) return null;
              return (
                <div className="px-6 py-5 border-t border-white/5 space-y-3">
                  {canQueueHuman && (
                    <button
                      type="button"
                      disabled={deciding}
                      onClick={() =>
                        handleDecision(
                          selectedCase.case_id,
                          "under_review",
                          "Queued for manual human review by admin"
                        )
                      }
                      className="w-full py-3 rounded-xl text-sm font-semibold border border-amber-500/40 bg-amber-500/10 text-amber-200 hover:bg-amber-500/15 transition-colors flex items-center justify-center gap-2"
                    >
                      <span>👤</span>
                      <span>Queue for human review</span>
                    </button>
                  )}
                  {canFinalize && (
                    <>
                      <p className="text-xs text-slate-400 text-center mb-1">Human-in-the-loop decision</p>
                      <div className="grid grid-cols-2 gap-3">
                        <button
                          disabled={deciding}
                          onClick={() => handleDecision(selectedCase.case_id, "approved")}
                          className="btn-success py-3 w-full"
                        >
                          {deciding ? "…" : "✓ Approve"}
                        </button>
                        <button
                          disabled={deciding}
                          onClick={() => handleDecision(selectedCase.case_id, "rejected")}
                          className="btn-danger py-3 w-full"
                        >
                          {deciding ? "…" : "✗ Reject"}
                        </button>
                      </div>
                      <button
                        disabled={deciding}
                        onClick={() => handleDecision(selectedCase.case_id, "exchange")}
                        className="btn-secondary w-full py-3 text-sm"
                      >
                        ↔ Mark as Exchange
                      </button>
                    </>
                  )}
                </div>
              );
            })()}
          </motion.aside>
        </div>
      )}
    </div>
  );
}
