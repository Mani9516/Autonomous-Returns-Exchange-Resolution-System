"use client";

import { motion } from "framer-motion";
import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { returnsApi, ReturnCase } from "@/lib/api";
import { BrandMark } from "@/components/BrandMark";
import { Suspense } from "react";

const STATUS_MAP: Record<string, { label: string; cls: string; icon: string; color: string }> = {
  processing:   { label: "Processing",   cls: "status-processing", icon: "⟳", color: "#60a5fa" },
  approved:     { label: "Approved",     cls: "status-approved",   icon: "✓", color: "#34d399" },
  rejected:     { label: "Rejected",     cls: "status-rejected",   icon: "✗", color: "#f87171" },
  escalated:    { label: "Escalated",    cls: "status-escalated",  icon: "⚡", color: "#fbbf24" },
  exchange:     { label: "Exchange",     cls: "status-exchange",   icon: "↔", color: "#a78bfa" },
  under_review: { label: "Under Review", cls: "status-escalated",  icon: "🔍", color: "#fbbf24" },
};

function TrackPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialCase = searchParams.get("case") || "";

  const [caseId, setCaseId] = useState(initialCase);
  const [inputId, setInputId] = useState(initialCase);
  const [caseData, setCaseData] = useState<ReturnCase | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [humanReviewLoading, setHumanReviewLoading] = useState(false);

  const fetchCase = useCallback(async (id: string) => {
    if (!id.trim()) return;
    setLoading(true);
    setError("");
    try {
      const res = await returnsApi.getStatus(id.trim());
      setCaseData(res.data);
      setCaseId(id.trim());
    } catch {
      setError("Case not found. Please check the case ID and try again.");
      setCaseData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!initialCase) return;
    queueMicrotask(() => {
      void fetchCase(initialCase);
    });
  }, [initialCase, fetchCase]);

  return (
    <div className="min-h-screen relative z-10">
      <header className="px-6 py-4 glass border-b border-white/5 flex items-center justify-between">
        <button onClick={() => router.push("/")} className="flex items-center gap-2 text-slate-400 hover:text-slate-200 transition-colors">
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
          </svg>
          <span className="text-sm font-medium">Back</span>
        </button>
        <div className="flex items-center gap-2">
          <BrandMark size={24} className="rounded-md" />
          <h1 className="text-sm font-semibold gradient-text-purple">Track Return Case</h1>
        </div>
        <div className="w-20" />
      </header>

      <div className="max-w-2xl mx-auto px-4 py-10">
        <div className="text-center mb-8">
          <h2 className="text-3xl font-black gradient-text mb-2">Case Tracker</h2>
          <p className="text-slate-500 text-sm">Enter your case ID to get real-time status and AI decision details.</p>
        </div>

        {/* Search */}
        <div className="card p-6 mb-6">
          <div className="flex gap-3">
            <input
              value={inputId}
              onChange={e => setInputId(e.target.value.toUpperCase())}
              onKeyDown={e => e.key === "Enter" && fetchCase(inputId)}
              placeholder="CASE-XXXXXX"
              className="input-field flex-1 font-mono tracking-wider"
            />
            <button onClick={() => fetchCase(inputId)} disabled={loading || !inputId.trim()}
              className="btn-primary px-6 py-3 flex-shrink-0">
              {loading ? <div className="spinner w-4 h-4 border-white/30 border-t-white" /> : "Track"}
            </button>
          </div>
          {error && (
            <div className="mt-3 p-3 rounded-xl bg-red-950/40 border border-red-900/40 text-xs text-red-300">{error}</div>
          )}
        </div>

        {/* Result */}
        {caseData && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
            {caseData.status !== "under_review" && (
              <div className="card p-5 border border-amber-500/20 bg-amber-950/15">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div>
                    <div className="text-sm font-semibold text-amber-200">Need a person to review this?</div>
                    <p className="text-xs text-slate-400 mt-1 max-w-md">
                      Queue this case for a human specialist. You will be contacted using the email on file.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={humanReviewLoading}
                    onClick={async () => {
                      setHumanReviewLoading(true);
                      try {
                        await returnsApi.requestHumanReview(caseData.case_id);
                        await fetchCase(caseData.case_id);
                      } catch {
                        setError("Could not request human review. Try again shortly.");
                      } finally {
                        setHumanReviewLoading(false);
                      }
                    }}
                    className="flex-shrink-0 py-2.5 px-5 rounded-xl text-sm font-semibold border border-amber-500/40 bg-amber-500/15 text-amber-100 hover:bg-amber-500/25 transition-colors disabled:opacity-50 whitespace-nowrap"
                  >
                    {humanReviewLoading ? "Submitting…" : "Request human review"}
                  </button>
                </div>
              </div>
            )}

            {caseData.status === "under_review" && (
              <div className="card p-5 border border-violet-500/20 bg-violet-950/20 text-sm text-slate-300">
                <span className="text-violet-300 font-medium">Human review in progress.</span>{" "}
                A team member will assess your case and update the status here.
              </div>
            )}

            {/* Status card */}
            <div className="card p-6">
              <div className="flex items-start justify-between mb-4">
                <div>
                  <code className="text-violet-300 font-mono text-sm">{caseData.case_id}</code>
                  <div className="text-xs text-slate-500 mt-1">Order #{caseData.order_number}</div>
                </div>
                <span className={`status-badge ${STATUS_MAP[caseData.status]?.cls || "status-processing"}`}>
                  {STATUS_MAP[caseData.status]?.icon} {STATUS_MAP[caseData.status]?.label || caseData.status}
                </span>
              </div>

              {/* Confidence */}
              <div className="mb-4">
                <div className="flex justify-between text-xs mb-2">
                  <span className="text-slate-500">AI Confidence</span>
                  <span className="font-semibold text-slate-300">{((caseData.confidence_score ?? 0) * 100).toFixed(1)}%</span>
                </div>
                <div className="progress-bar">
                  <div className="progress-fill" style={{ width: `${(caseData.confidence_score ?? 0) * 100}%` }} />
                </div>
              </div>

              {/* Details grid */}
              <div className="grid grid-cols-2 gap-3">
                {[
                  ["Customer", caseData.customer_name],
                  ["Reason", caseData.reason?.replace(/_/g, " ")],
                  ["Submitted", new Date(caseData.submitted_at).toLocaleDateString()],
                  ["Resolved", caseData.resolved_at ? new Date(caseData.resolved_at).toLocaleDateString() : "Pending"],
                  ...(caseData.item_value ? [["Item Value", `$${caseData.item_value}`]] : []),
                  ...(caseData.refund_amount ? [["Refund Amount", `$${caseData.refund_amount}`]] : []),
                ].map(([k, v]) => (
                  <div key={k} className="p-3 rounded-xl bg-white/3">
                    <div className="text-xs text-slate-500 mb-1">{k}</div>
                    <div className="text-sm font-medium text-slate-200 capitalize">{v}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Active agent */}
            {caseData.active_agent && caseData.status === "processing" && (
              <div className="card p-5 flex items-center gap-4">
                <div className="spinner w-8 h-8 flex-shrink-0" style={{ borderWidth: 2 }} />
                <div>
                  <div className="text-sm font-semibold text-slate-200">{caseData.active_agent}</div>
                  <div className="text-xs text-slate-500 mt-0.5">Currently processing your request…</div>
                </div>
              </div>
            )}

            {caseData.active_agent && caseData.status === "under_review" && (
              <div className="card p-5 flex items-center gap-4 border border-amber-500/15">
                <div className="text-2xl flex-shrink-0">👤</div>
                <div>
                  <div className="text-sm font-semibold text-slate-200">{caseData.active_agent}</div>
                  <div className="text-xs text-slate-500 mt-0.5">Waiting for a specialist to pick up this case.</div>
                </div>
              </div>
            )}

            {/* Timeline */}
            {caseData.timeline && caseData.timeline.length > 0 && (
              <div className="card p-6">
                <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-5">Processing Timeline</h3>
                <div className="space-y-5">
                  {caseData.timeline.map((t, i) => (
                    <div key={i} className="timeline-item">
                      <div className="timeline-dot" style={{ background: i === 0 ? "#7c3aed" : i === caseData.timeline!.length - 1 ? STATUS_MAP[caseData.status]?.color : "#475569" }} />
                      <div>
                        <div className="text-sm font-medium text-slate-200">{t.event}</div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {t.agent} · {new Date(t.timestamp).toLocaleString()}
                        </div>
                        {t.reason && (
                          <div className="text-xs text-slate-400 mt-1 italic">
                            &ldquo;{t.reason}&rdquo;
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* CTA based on status */}
            {caseData.status === "approved" && (
              <div className="card p-5 border-emerald-900/30 bg-emerald-950/20">
                <div className="flex items-center gap-3">
                  <div className="text-2xl">✅</div>
                  <div>
                    <div className="text-sm font-semibold text-emerald-300">Your return has been approved!</div>
                    <div className="text-xs text-slate-400 mt-0.5">Refund will be processed within 3–5 business days.</div>
                  </div>
                </div>
              </div>
            )}
            {caseData.status === "rejected" && (
              <div className="card p-5 border-red-900/30 bg-red-950/20">
                <div className="flex items-center gap-3">
                  <div className="text-2xl">❌</div>
                  <div>
                    <div className="text-sm font-semibold text-red-300">Return not approved</div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      You may submit an appeal with additional evidence.
                    </div>
                  </div>
                </div>
              </div>
            )}
          </motion.div>
        )}
      </div>
    </div>
  );
}

export default function TrackPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center relative z-10">
      <div className="spinner w-10 h-10" style={{ borderWidth: 3 }} />
    </div>}>
      <TrackPageContent />
    </Suspense>
  );
}
