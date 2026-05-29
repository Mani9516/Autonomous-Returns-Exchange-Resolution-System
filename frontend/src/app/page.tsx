"use client";

import { motion, AnimatePresence } from "framer-motion";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { authApi } from "@/lib/api";

const FEATURES = [
  { icon: "🤖", label: "Multi-Agent AI", desc: "LangGraph + CrewAI + AutoGen" },
  { icon: "⚡", label: "Real-Time Processing", desc: "Streaming agent status updates" },
  { icon: "🔍", label: "Vision Analysis", desc: "AI image & video assessment" },
  { icon: "🔄", label: "BPMN Workflows", desc: "Automated decision pipelines" },
  { icon: "🛡️", label: "Fraud Detection", desc: "RL-optimized anomaly scoring" },
  { icon: "👤", label: "Human-in-the-Loop", desc: "Escalation & review queues" },
];

export default function HomePage() {
  const router = useRouter();
  const [tab, setTab] = useState<"customer" | "admin">("customer");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Admin login form state
  const [adminUser, setAdminUser] = useState("");
  const [adminPass, setAdminPass] = useState("");

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await authApi.login(adminUser, adminPass);
      localStorage.setItem("token", res.data.access_token);
      localStorage.setItem("user", JSON.stringify(res.data.user));
      router.push("/admin");
    } catch (err: any) {
      setError(err.response?.data?.detail || "Invalid credentials.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen relative z-10 flex flex-col">
      {/* Header */}
      <header className="px-8 py-5 flex items-center justify-between glass border-b border-white/5">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-600 to-indigo-600 flex items-center justify-center text-sm font-bold">A</div>
          <span className="font-semibold text-sm tracking-wide">ARES</span>
          <span className="text-xs text-slate-500 ml-1">Autonomous Returns & Exchange</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="pulse-dot" />
          <span className="text-xs text-emerald-400 font-medium">System Online</span>
        </div>
      </header>

      <main className="flex-1 flex flex-col lg:flex-row">
        {/* LEFT: Hero */}
        <div className="lg:w-1/2 flex flex-col justify-center px-10 py-16 lg:px-16">
          <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7 }}>
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full glass border border-violet-500/20 text-xs text-violet-300 font-medium mb-6">
              <span className="w-1.5 h-1.5 rounded-full bg-violet-400 animate-pulse" />
              Enterprise AI Platform v2.0
            </div>

            <h1 className="text-5xl lg:text-6xl font-black leading-tight mb-6">
              <span className="gradient-text">Autonomous</span>
              <br />
              <span className="text-slate-100">Returns &</span>
              <br />
              <span className="text-slate-100">Exchange</span>
              <br />
              <span className="gradient-text-purple">Resolution</span>
            </h1>

            <p className="text-slate-400 text-lg leading-relaxed mb-10 max-w-md">
              Multi-agent AI system that autonomously processes return requests, assesses visual proof, 
              applies policies, and resolves cases — all in real time.
            </p>

            <div className="grid grid-cols-2 gap-3">
              {FEATURES.map((f, i) => (
                <motion.div
                  key={f.label}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.1 * i + 0.3 }}
                  className="card p-3 flex items-start gap-3"
                >
                  <span className="text-xl">{f.icon}</span>
                  <div>
                    <div className="text-xs font-semibold text-slate-200">{f.label}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{f.desc}</div>
                  </div>
                </motion.div>
              ))}
            </div>
          </motion.div>
        </div>

        {/* RIGHT: Portal */}
        <div className="lg:w-1/2 flex items-center justify-center p-8 lg:p-12">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="w-full max-w-md"
          >
            {/* Tab toggle */}
            <div className="glass rounded-2xl p-1 flex mb-6 border border-white/5">
              {(["customer", "admin"] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => { setTab(t); setError(""); }}
                  className={`flex-1 py-2.5 rounded-xl text-sm font-semibold transition-all duration-300 ${
                    tab === t
                      ? "bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-lg"
                      : "text-slate-500 hover:text-slate-300"
                  }`}
                >
                  {t === "customer" ? "🛍️ Customer Portal" : "⚙️ Admin Access"}
                </button>
              ))}
            </div>

            {/* Panel */}
            <AnimatePresence mode="wait">
              {tab === "customer" ? (
                <motion.div
                  key="customer"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.25 }}
                >
                  <div className="card p-8">
                    <h2 className="text-xl font-bold text-slate-100 mb-1">Start a Return Request</h2>
                    <p className="text-sm text-slate-500 mb-6">Our AI agents will process your request in under 2 minutes.</p>

                    <button
                      onClick={() => router.push("/portal")}
                      className="btn-primary w-full py-3.5 text-base mb-4"
                    >
                      <span>Open Return Portal</span>
                      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
                      </svg>
                    </button>

                    <button
                      onClick={() => router.push("/track")}
                      className="btn-secondary w-full py-3"
                    >
                      Track Existing Case
                    </button>

                    <div className="mt-6 p-4 rounded-xl bg-violet-950/30 border border-violet-900/30">
                      <p className="text-xs text-violet-300/70 text-center">
                        Average resolution time: <strong className="text-violet-300">47 seconds</strong> · 
                        Auto-approval rate: <strong className="text-violet-300">84%</strong>
                      </p>
                    </div>
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key="admin"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.25 }}
                >
                  <div className="card p-8">
                    <h2 className="text-xl font-bold text-slate-100 mb-1">Admin Dashboard</h2>
                    <p className="text-sm text-slate-500 mb-6">Access AI orchestration, review queues, and analytics.</p>

                    <form onSubmit={handleAdminLogin} className="space-y-4">
                      <div>
                        <label className="block text-xs font-medium text-slate-400 mb-2">Username</label>
                        <input
                          type="text"
                          value={adminUser}
                          onChange={(e) => setAdminUser(e.target.value)}
                          placeholder="Username"
                          className="input-field"
                          required
                          autoComplete="username"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-400 mb-2">Password</label>
                        <input
                          type="password"
                          value={adminPass}
                          onChange={(e) => setAdminPass(e.target.value)}
                          placeholder="••••••••"
                          className="input-field"
                          required
                          autoComplete="current-password"
                        />
                      </div>

                      {error && (
                        <motion.div
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          className="p-3 rounded-xl bg-red-950/40 border border-red-900/40 text-xs text-red-300"
                        >
                          {error}
                        </motion.div>
                      )}

                      <button type="submit" disabled={loading} className="btn-primary w-full py-3.5">
                        {loading ? (
                          <><div className="spinner w-4 h-4 border-white/30 border-t-white" /><span>Authenticating…</span></>
                        ) : (
                          <><span>Login to Dashboard</span><svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 16l-4-4m0 0l4-4m-4 4h14" /></svg></>
                        )}
                      </button>
                    </form>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </div>
      </main>
    </div>
  );
}
