"use client";

import { motion, AnimatePresence } from "framer-motion";
import { useState, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { returnsApi, streamCaseProcessing, AgentUpdate } from "@/lib/api";
import { BrandMark } from "@/components/BrandMark";

const REASONS = [
  { value: "damaged", label: "Damaged Item", icon: "💥" },
  { value: "wrong_item", label: "Wrong Item Received", icon: "📦" },
  { value: "not_as_described", label: "Not as Described", icon: "📋" },
  { value: "defective", label: "Defective / Faulty", icon: "⚠️" },
  { value: "changed_mind", label: "Changed Mind", icon: "↩️" },
];

const AGENT_STEPS = [
  "Document Intake Agent",
  "Vision Assessment Agent",
  "Policy Lookup Agent",
  "Fraud Detection Agent",
  "Resolution Agent",
  "Notification Agent",
];

type Step = "form" | "uploading" | "processing" | "done";

export default function CustomerPortal() {
  const router = useRouter();
  const dropRef = useRef<HTMLDivElement>(null);

  const [step, setStep] = useState<Step>("form");
  const [dragOver, setDragOver] = useState(false);
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofPreview, setProofPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const [form, setForm] = useState({
    order_number: "",
    customer_name: "",
    customer_email: "",
    reason: "damaged",
    description: "",
    item_value: "",
  });

  const [caseId, setCaseId] = useState("");
  const [agents, setAgents] = useState<AgentUpdate[]>([]);
  const [currentAgent, setCurrentAgent] = useState("");
  const [confidence, setConfidence] = useState(0);
  const [finalDecision, setFinalDecision] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [humanReviewLoading, setHumanReviewLoading] = useState(false);
  const [humanReviewDone, setHumanReviewDone] = useState(false);
  const [humanReviewErr, setHumanReviewErr] = useState("");
  const [resolutionDetail, setResolutionDetail] = useState<string | null>(null);

  // File handling
  const handleFile = (file: File) => {
    setProofFile(file);
    if (file.type.startsWith("image/")) {
      const reader = new FileReader();
      reader.onload = (e) => setProofPreview(e.target?.result as string);
      reader.readAsDataURL(file);
    } else {
      setProofPreview(null);
    }
  };

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFile(file);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError("");

    try {
      // Upload proof if provided
      let proofUrl: string | undefined;
      if (proofFile) {
        setStep("uploading");
        const uploadRes = await returnsApi.uploadProof(proofFile);
        proofUrl = uploadRes.data.url;
      }

      // Submit return
      const payload = {
        order_number: form.order_number,
        customer_name: form.customer_name,
        customer_email: form.customer_email,
        reason: form.reason,
        description: form.description,
        proof_url: proofUrl,
        item_value: form.item_value ? parseFloat(form.item_value) : undefined,
      };

      const res = await returnsApi.submit(payload);
      const id = res.data.case_id;
      setCaseId(id);
      setStep("processing");
      setResolutionDetail(null);

      // Start SSE stream; then load authoritative case outcome (fixes SSE vs React ordering)
      streamCaseProcessing(
        id,
        (update: AgentUpdate) => {
          setCurrentAgent(update.agent);
          setConfidence(update.confidence ?? 0);
          setAgents((prev) => [...prev, update]);
        },
        async () => {
          try {
            const { data } = await returnsApi.getStatus(id);
            if (data.status) setFinalDecision(data.status);
            if (typeof data.confidence_score === "number") {
              setConfidence(data.confidence_score);
            }
            setResolutionDetail(data.vision_reject_reason ?? null);
          } catch {
            setAgents((prev) => {
              const last = prev[prev.length - 1];
              if (last?.decision) setFinalDecision(last.decision);
              return prev;
            });
          }
          setStep("done");
        }
      );
    } catch (err: any) {
      setError(err.response?.data?.detail || "Submission failed. Please try again.");
      setStep("form");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen relative z-10">
      {/* Header */}
      <header className="px-6 py-4 glass border-b border-white/5 flex items-center justify-between">
        <button onClick={() => router.push("/")} className="flex items-center gap-2 text-slate-400 hover:text-slate-200 transition-colors">
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
          </svg>
          <span className="text-sm font-medium">Back</span>
        </button>
        <div className="flex items-center gap-2">
          <BrandMark size={24} className="rounded-md" />
          <h1 className="text-sm font-semibold gradient-text-purple">Customer Return Portal</h1>
        </div>
        <div className="w-20" />
      </header>

      <div className="max-w-2xl mx-auto px-4 py-10">
        <AnimatePresence mode="wait">

          {/* STEP: FORM */}
          {step === "form" && (
            <motion.div key="form" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <div className="text-center mb-8">
                <h2 className="text-3xl font-black gradient-text mb-2">Submit Return Request</h2>
                <p className="text-slate-500 text-sm">Fill in the details below. Our AI will resolve your case in under 2 minutes.</p>
              </div>

              <form onSubmit={handleSubmit} className="card p-8 space-y-5">
                {/* Order + Name */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-2">Order Number *</label>
                    <input required value={form.order_number} onChange={e => setForm({...form, order_number: e.target.value})}
                      placeholder="ORD-12345" className="input-field" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-2">Item Value ($)</label>
                    <input type="number" min="0" value={form.item_value} onChange={e => setForm({...form, item_value: e.target.value})}
                      placeholder="49.99" className="input-field" />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-2">Full Name *</label>
                    <input required value={form.customer_name} onChange={e => setForm({...form, customer_name: e.target.value})}
                      placeholder="John Smith" className="input-field" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-2">Email *</label>
                    <input required type="email" value={form.customer_email} onChange={e => setForm({...form, customer_email: e.target.value})}
                      placeholder="john@email.com" className="input-field" />
                  </div>
                </div>

                {/* Reason */}
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-3">Return Reason *</label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {REASONS.map(r => (
                      <button key={r.value} type="button"
                        onClick={() => setForm({...form, reason: r.value})}
                        className={`p-3 rounded-xl border text-left transition-all duration-200 ${
                          form.reason === r.value
                            ? "border-violet-500/50 bg-violet-500/10 text-violet-300"
                            : "border-white/5 bg-white/2 text-slate-400 hover:border-white/10"
                        }`}
                      >
                        <div className="text-lg mb-1">{r.icon}</div>
                        <div className="text-xs font-medium leading-tight">{r.label}</div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Description */}
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-2">Description</label>
                  <textarea value={form.description} onChange={e => setForm({...form, description: e.target.value})}
                    placeholder="Describe the issue in detail..." rows={3}
                    className="input-field resize-none" />
                  <p className="text-xs text-slate-500 mt-1.5">
                    If you upload a photo, mention visible facts (for example color) so it can be checked against your image.
                  </p>
                </div>

                {/* Proof Upload */}
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-2">Visual Proof (Image/Video)</label>
                  <div
                    ref={dropRef}
                    onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                    onDragLeave={() => setDragOver(false)}
                    onDrop={onDrop}
                    onClick={() => document.getElementById("file-input")?.click()}
                    className={`drop-zone ${dragOver ? "dragover" : ""}`}
                  >
                    {proofPreview ? (
                      <div className="flex flex-col items-center gap-3">
                        <img src={proofPreview} alt="Preview" className="max-h-32 rounded-lg object-cover" />
                        <span className="text-xs text-slate-400">{proofFile?.name}</span>
                        <button type="button" onClick={(e) => { e.stopPropagation(); setProofFile(null); setProofPreview(null); }}
                          className="text-xs text-red-400 hover:text-red-300">Remove</button>
                      </div>
                    ) : proofFile ? (
                      <div className="flex flex-col items-center gap-2">
                        <div className="text-3xl">🎬</div>
                        <span className="text-xs text-slate-300">{proofFile.name}</span>
                        <button type="button" onClick={(e) => { e.stopPropagation(); setProofFile(null); }}
                          className="text-xs text-red-400 hover:text-red-300">Remove</button>
                      </div>
                    ) : (
                      <div>
                        <div className="text-3xl mb-3">📎</div>
                        <p className="text-sm text-slate-300 mb-1">Drag & drop or <span className="text-violet-400">browse</span></p>
                        <p className="text-xs text-slate-500">JPG, PNG, MP4 up to 50MB</p>
                      </div>
                    )}
                    <input id="file-input" type="file" accept="image/*,video/mp4" className="hidden"
                      onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }} />
                  </div>
                </div>

                {error && (
                  <div className="p-3 rounded-xl bg-red-950/40 border border-red-900/40 text-xs text-red-300">{error}</div>
                )}

                <button type="submit" disabled={submitting} className="btn-primary w-full py-4 text-base">
                  {submitting
                    ? <><div className="spinner w-5 h-5 border-white/30 border-t-white" /><span>Submitting…</span></>
                    : <><span>Submit to AI Agents</span><svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" /></svg></>
                  }
                </button>
              </form>
            </motion.div>
          )}

          {/* STEP: UPLOADING */}
          {step === "uploading" && (
            <motion.div key="uploading" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="text-center py-20">
              <div className="spinner w-12 h-12 mx-auto mb-4" style={{ borderWidth: 3 }} />
              <h3 className="text-lg font-semibold text-slate-200">Uploading Proof…</h3>
              <p className="text-slate-500 text-sm mt-2">Securely transmitting your evidence to the AI vision system.</p>
            </motion.div>
          )}

          {/* STEP: PROCESSING */}
          {step === "processing" && (
            <motion.div key="processing" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
              <div className="text-center mb-8">
                <h2 className="text-2xl font-black gradient-text mb-2">AI Agents Processing</h2>
                <p className="text-slate-500 text-sm">Case <code className="text-violet-300 font-mono text-xs">{caseId}</code></p>
              </div>

              {/* Confidence meter */}
              <div className="card p-6 mb-6">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Overall Confidence</span>
                  <span className="text-lg font-bold gradient-text-purple">{(confidence * 100).toFixed(0)}%</span>
                </div>
                <div className="progress-bar">
                  <div className="progress-fill" style={{ width: `${confidence * 100}%` }} />
                </div>
              </div>

              {/* Agent pipeline */}
              <div className="card p-6">
                <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-4">Agent Pipeline</h3>
                <div className="space-y-2">
                  {AGENT_STEPS.map((agent, i) => {
                    const isDone = agents.some(a => a.agent === agent);
                    const isActive = currentAgent === agent;
                    return (
                      <motion.div
                        key={agent}
                        className={`agent-item ${isActive ? "active" : isDone ? "done" : "idle"}`}
                        animate={isActive ? { scale: [1, 1.01, 1] } : {}}
                        transition={{ repeat: Infinity, duration: 1.5 }}
                      >
                        <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 ${
                          isActive ? "bg-violet-500/30 text-violet-300" :
                          isDone ? "bg-emerald-500/20 text-emerald-400" :
                          "bg-white/5 text-slate-600"
                        }`}>
                          {isDone ? "✓" : isActive ? "⟳" : i + 1}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className={`text-sm font-medium truncate ${isActive ? "text-violet-300" : isDone ? "text-emerald-400" : "text-slate-600"}`}>
                            {agent}
                          </div>
                          {isActive && <div className="text-xs text-slate-500 mt-0.5">Analyzing…</div>}
                          {isDone && <div className="text-xs text-emerald-500/60 mt-0.5">Complete</div>}
                        </div>
                        {isActive && <div className="spinner w-4 h-4 flex-shrink-0" />}
                      </motion.div>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          )}

          {/* STEP: DONE */}
          {step === "done" && (
            <motion.div key="done" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="text-center">
              <div className="card p-10 mb-6">
                <motion.div
                  initial={{ scale: 0 }} animate={{ scale: 1 }}
                  transition={{ type: "spring", stiffness: 200, damping: 15, delay: 0.1 }}
                  className={`w-20 h-20 rounded-full mx-auto flex items-center justify-center text-4xl mb-6 ${
                    finalDecision === "approved" ? "bg-emerald-500/20" :
                    finalDecision === "rejected" ? "bg-red-500/20" :
                    "bg-amber-500/20"
                  }`}
                >
                  {finalDecision === "approved" ? "✅" : finalDecision === "rejected" ? "❌" : "🔍"}
                </motion.div>

                <h2 className="text-2xl font-black text-slate-100 mb-2">
                  {finalDecision === "approved" ? "Return Approved!" :
                   finalDecision === "rejected" ? "Return Not Approved" :
                   "Case Under Review"}
                </h2>
                <p className="text-slate-400 text-sm mb-1">
                  {finalDecision === "approved"
                    ? "Your refund will be processed within 3-5 business days."
                    : finalDecision === "rejected"
                    ? "This case didn't meet our automated criteria. You may appeal."
                    : "A human reviewer has been assigned to assess your case."}
                </p>
                {finalDecision === "rejected" && resolutionDetail && (
                  <p className="text-xs text-amber-200/90 mt-3 px-2 leading-relaxed border border-amber-500/20 rounded-xl py-2 bg-amber-950/30">
                    {resolutionDetail}
                  </p>
                )}
                <code className="text-xs text-violet-300 font-mono">{caseId}</code>

                <div className="mt-6 flex flex-col gap-3">
                  <button
                    type="button"
                    disabled={humanReviewLoading || humanReviewDone}
                    onClick={async () => {
                      if (!caseId) return;
                      setHumanReviewLoading(true);
                      setHumanReviewErr("");
                      try {
                        await returnsApi.requestHumanReview(caseId);
                        setHumanReviewDone(true);
                      } catch {
                        setHumanReviewErr("Could not queue human review. Please try again or use Track Case.");
                      } finally {
                        setHumanReviewLoading(false);
                      }
                    }}
                    className="w-full py-3 rounded-xl text-sm font-semibold border border-amber-500/40 bg-amber-500/10 text-amber-200 hover:bg-amber-500/15 transition-colors disabled:opacity-50"
                  >
                    {humanReviewLoading ? "Submitting…" : humanReviewDone ? "Human review requested" : "Request human review"}
                  </button>
                  {humanReviewErr && (
                    <p className="text-xs text-red-300 text-center px-2">{humanReviewErr}</p>
                  )}
                  {humanReviewDone && (
                    <p className="text-xs text-emerald-400/90 text-center px-2">
                      A human reviewer will look at your case and contact you by email.
                    </p>
                  )}
                  <button onClick={() => router.push(`/track?case=${caseId}`)} className="btn-primary py-3">
                    View Full Case Details
                  </button>
                  <button onClick={() => { setStep("form"); setAgents([]); setConfidence(0); setCaseId(""); setFinalDecision(""); setHumanReviewDone(false); setHumanReviewErr(""); setResolutionDetail(null); }}
                    className="btn-secondary py-3">
                    Submit Another Return
                  </button>
                </div>
              </div>

              {/* Final confidence */}
              <div className="card p-5 flex items-center justify-between">
                <span className="text-sm text-slate-400">AI Confidence Score</span>
                <span className="text-lg font-bold gradient-text-purple">{(confidence * 100).toFixed(1)}%</span>
              </div>
            </motion.div>
          )}

        </AnimatePresence>
      </div>
    </div>
  );
}
