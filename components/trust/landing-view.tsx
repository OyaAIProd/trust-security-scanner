"use client";

import React from "react"

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Shield, Github, Globe, Sparkles, Lock, Zap, Bot, BarChart3, GitBranch } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getCommunityStats } from "@/lib/api";
import type { CommunityStats } from "@/lib/api";
import { GRADE_CONFIGS } from "@/lib/types";
import { validateUrl, validateGitHubUrl } from "@/lib/validators";
import { AuthButton } from "@/components/trust/AuthButton";
import { UpgradeModal } from "@/components/trust/UpgradeModal";
import { useSubscription } from "@/lib/subscription";
import { GridScan } from "@/components/trust/GridScan";

const SCAN_HISTORY_KEY = "trust_scan_ids";

export function saveScanToHistory(scanId: string) {
  try {
    const stored = localStorage.getItem(SCAN_HISTORY_KEY);
    const ids: string[] = stored ? JSON.parse(stored) : [];
    if (!ids.includes(scanId)) {
      ids.unshift(scanId);
      if (ids.length > 20) ids.pop();
      localStorage.setItem(SCAN_HISTORY_KEY, JSON.stringify(ids));
    }
  } catch {
    // localStorage unavailable
  }
}

interface LandingViewProps {
  onStartScan: (target: string) => void | Promise<void>;
  onStartRepoScan?: (repoUrl: string, branch: string) => void | Promise<void>;
  onNavigateToMcp?: () => void;
  onViewReport?: (scanId: string) => void;
  onViewRepoReport?: (scanId: string) => void;
}

export function LandingView({ onStartScan, onStartRepoScan, onNavigateToMcp }: LandingViewProps) {
  const [inputValue, setInputValue] = useState("");
  const [isFocused, setIsFocused] = useState(false);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const subscription = useSubscription();
  const [urlError, setUrlError] = useState<string | null>(null);
  const [scanTab, setScanTab] = useState<"url" | "github">("url");
  const [branchValue, setBranchValue] = useState("main");
  const [communityStats, setCommunityStats] = useState<CommunityStats | null>(null);

  const handleInputChange = useCallback((value: string) => {
    setInputValue(value);
    if (urlError) setUrlError(null);
  }, [urlError]);

  useEffect(() => {
    getCommunityStats()
      .then(setCommunityStats)
      .catch(() => {});
  }, []);

  const isInputValid = inputValue.trim()
    ? scanTab === "github"
      ? validateGitHubUrl(inputValue).valid
      : validateUrl(inputValue).valid
    : false;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (scanTab === "github") {
      const result = validateGitHubUrl(inputValue);
      if (!result.valid) {
        setUrlError(result.error || "Enter a valid GitHub repo (e.g., owner/repo)");
        return;
      }
      onStartRepoScan?.(inputValue.trim(), branchValue.trim() || "main");
    } else {
      const result = validateUrl(inputValue);
      if (!result.valid) {
        setUrlError(result.error || "Please enter a valid URL");
        return;
      }
      onStartScan(inputValue.trim());
    }
  };

  const handleTabSwitch = (tab: "url" | "github") => {
    setScanTab(tab);
    setInputValue("");
    setUrlError(null);
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* GridScan background */}
      <div className="fixed inset-0 z-0 pointer-events-none">
        <GridScan
          linesColor="#00f3ff"
          scanColor="#00f3ff"
          scanOpacity={0.55}
          gridScale={0.13}
          lineThickness={1.2}
          bloomIntensity={0.4}
          bloomThreshold={0.1}
          bloomSmoothing={0.3}
          chromaticAberration={0.0008}
          noiseIntensity={0.008}
          scanGlow={0.7}
          scanSoftness={2.5}
          scanDuration={3.0}
          scanDelay={1.5}
          enablePost={true}
          className="opacity-25"
        />
      </div>
      {/* Header */}
      <header className="relative z-10 flex items-center justify-between px-6 py-4 md:px-12">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.3 }}
          className="flex items-center gap-3"
        >
          <div className="relative">
            <Shield className="w-8 h-8 text-neon-cyan" />
            <div className="absolute inset-0 w-8 h-8 bg-neon-cyan/30 blur-lg" />
          </div>
          <span className="text-xl font-semibold tracking-tight text-foreground">
            Trust
          </span>
        </motion.div>

        <motion.nav
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.3, delay: 0.05 }}
          className="flex items-center gap-4"
        >
          <Link
            href="/pricing"
            className="text-sm text-muted-foreground hover:text-foreground transition-colors hidden sm:block"
          >
            Pricing
          </Link>
          <AuthButton />
          {subscription.plan === "free" && (
            <Button
              size="sm"
              onClick={() => setUpgradeOpen(true)}
              className="bg-neon-cyan text-black hover:bg-neon-cyan/90 font-semibold hidden sm:flex"
            >
              Upgrade →
            </Button>
          )}
        </motion.nav>
      </header>

      {/* Hero Section */}
      <div className="flex-1 flex flex-col items-center justify-center px-6 py-12 md:py-20">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.1 }}
          className="text-center max-w-4xl mx-auto"
        >
          {/* Headline */}
          <h1 className="text-4xl md:text-6xl lg:text-7xl font-bold tracking-tight text-foreground mb-6 text-balance">
            <span className="text-neon-cyan neon-text">AI-Native</span> Security
            for Indie Devs
          </h1>

          <p className="text-lg md:text-xl text-muted-foreground max-w-2xl mx-auto mb-12 text-pretty">
            Scan your site or repo for vulnerabilities, API leaks, and privacy risks — free, in 30 seconds.
          </p>

          {/* Scan Tab Switcher */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.2 }}
            className="flex gap-1 glass rounded-lg p-1 w-fit mx-auto mb-4"
            role="tablist"
            aria-label="Scan type"
          >
            <button
              onClick={() => handleTabSwitch("url")}
              role="tab"
              aria-selected={scanTab === "url"}
              aria-controls="scan-input-panel"
              className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                scanTab === "url"
                  ? "bg-neon-cyan/20 text-neon-cyan"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Globe className="w-4 h-4" aria-hidden="true" />
              URL Scan
            </button>
            <button
              onClick={() => handleTabSwitch("github")}
              role="tab"
              aria-selected={scanTab === "github"}
              aria-controls="scan-input-panel"
              className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                scanTab === "github"
                  ? "bg-neon-cyan/20 text-neon-cyan"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Github className="w-4 h-4" aria-hidden="true" />
              GitHub Repo
            </button>
          </motion.div>

          {/* Input Area */}
          <form onSubmit={handleSubmit} className="w-full max-w-2xl mx-auto" id="scan-input-panel" role="tabpanel" aria-label={scanTab === "github" ? "GitHub repository scan" : "URL scan"}>
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.25 }}
              className={`relative glass-strong rounded-2xl p-2 transition-all duration-300 ${
                isFocused ? "neon-border neon-glow" : ""
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2 px-4 py-3 text-muted-foreground">
                  {scanTab === "github" ? (
                    <Github className="w-5 h-5" />
                  ) : (
                    <Globe className="w-5 h-5" />
                  )}
                </div>
                <input
                  type="text"
                  value={inputValue}
                  onChange={(e) => handleInputChange(e.target.value)}
                  onFocus={() => setIsFocused(true)}
                  onBlur={() => setIsFocused(false)}
                  placeholder={
                    scanTab === "github"
                      ? "owner/repo or https://github.com/owner/repo"
                      : "Enter URL to scan (e.g. https://example.com)"
                  }
                  aria-label={scanTab === "github" ? "GitHub repository URL or owner/repo" : "URL to scan"}
                  className="flex-1 bg-transparent border-none outline-none text-foreground placeholder:text-muted-foreground text-lg py-3"
                />
                <Button
                  type="submit"
                  disabled={!inputValue.trim() || !isInputValid}
                  aria-label="Start security scan"
                  className="bg-neon-cyan text-background hover:bg-neon-cyan/90 font-semibold px-6 py-6 rounded-xl disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Zap className="w-5 h-5 mr-2" />
                  Scan Now
                </Button>
              </div>
            </motion.div>

            {/* Branch input for GitHub tab */}
            {scanTab === "github" && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.3 }}
                className="mt-2 flex items-center gap-2 max-w-xs"
              >
                <span className="text-xs text-muted-foreground whitespace-nowrap">Branch:</span>
                <input
                  type="text"
                  value={branchValue}
                  onChange={(e) => setBranchValue(e.target.value)}
                  placeholder="main"
                  aria-label="Git branch name"
                  className="glass rounded-lg px-3 py-1.5 text-sm bg-transparent border border-white/10 outline-none text-foreground placeholder:text-muted-foreground focus:border-neon-cyan/30 transition-colors w-full"
                />
              </motion.div>
            )}

            {urlError && (
              <p className="text-red-400 text-sm mt-2" role="alert">{urlError}</p>
            )}
          </form>

          {/* Quick examples */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.3, delay: 0.3 }}
            className="flex flex-wrap items-center justify-center gap-3 mt-6"
          >
            <span className="text-sm text-muted-foreground">Try:</span>
            {scanTab === "github"
              ? [
                  "facebook/react",
                  "vercel/next.js",
                ].map((example) => (
                  <button
                    key={example}
                    type="button"
                    onClick={() => handleInputChange(example)}
                    className="text-sm text-neon-cyan/70 hover:text-neon-cyan underline underline-offset-2 cursor-pointer transition-colors"
                  >
                    {example}
                  </button>
                ))
              : [
                  "http://testphp.vulnweb.com",
                  "https://juice-shop.herokuapp.com",
                ].map((example) => (
                  <button
                    key={example}
                    type="button"
                    onClick={() => handleInputChange(example)}
                    className="text-sm text-neon-cyan/70 hover:text-neon-cyan underline underline-offset-2 cursor-pointer transition-colors"
                  >
                    {example}
                  </button>
                ))
            }
          </motion.div>
        </motion.div>

        {/* Feature Cards */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.35 }}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 max-w-5xl mx-auto mt-20 px-4"
        >
          {[
            {
              icon: Shield,
              title: "Vulnerability Scanning",
              description:
                "Deep analysis of your codebase for security vulnerabilities using AI-powered detection.",
              cta: null,
            },
            {
              icon: Lock,
              title: "API Key Detection",
              description:
                "Find exposed secrets, API keys, and credentials before they become a breach.",
              cta: null,
            },
            {
              icon: Sparkles,
              title: "AI Fix Assistant",
              description:
                "Get instant, AI-generated fixes with explanations tailored for developers.",
              cta: null,
            },
            {
              icon: Bot,
              title: "MCP Agent",
              description:
                "Integrate Trust into Claude Code or Cursor. Run scans without leaving your IDE.",
              cta: { label: "Set Up →", action: onNavigateToMcp },
            },
          ].map((feature) => (
            <div
              key={feature.title}
              className="glass rounded-2xl p-6 hover:bg-white/[0.04] transition-colors group flex flex-col"
            >
              <div className="w-12 h-12 rounded-xl bg-neon-cyan/10 flex items-center justify-center mb-4 group-hover:bg-neon-cyan/20 transition-colors">
                <feature.icon className="w-6 h-6 text-neon-cyan" />
              </div>
              <h3 className="text-lg font-semibold text-foreground mb-2">
                {feature.title}
              </h3>
              <p className="text-sm text-muted-foreground leading-relaxed flex-1">
                {feature.description}
              </p>
              {feature.cta && (
                <button
                  onClick={feature.cta.action}
                  className="mt-3 text-xs text-neon-cyan hover:underline underline-offset-2 text-left transition-colors"
                >
                  {feature.cta.label}
                </button>
              )}
            </div>
          ))}
        </motion.div>

        {/* Community Stats Banner */}
        {communityStats && communityStats.total_scans > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.4 }}
            className="w-full max-w-3xl mx-auto mt-20 px-4"
          >
            <div className="glass rounded-2xl p-6">
              <div className="flex items-center justify-center gap-3 mb-5">
                <BarChart3 className="w-5 h-5 text-neon-cyan" />
                <h2 className="text-lg font-semibold text-foreground">Community Stats</h2>
              </div>
              <div className="grid grid-cols-3 gap-6 text-center">
                <div>
                  <div className="flex items-center justify-center gap-2 mb-1">
                    <Globe className="w-4 h-4 text-muted-foreground" />
                    <span className="text-xs text-muted-foreground uppercase tracking-wider">URL Scans</span>
                  </div>
                  <p className="text-2xl font-bold text-foreground">
                    {communityStats.total_url_scans.toLocaleString()}
                  </p>
                </div>
                <div>
                  <div className="flex items-center justify-center gap-2 mb-1">
                    <GitBranch className="w-4 h-4 text-muted-foreground" />
                    <span className="text-xs text-muted-foreground uppercase tracking-wider">Repo Scans</span>
                  </div>
                  <p className="text-2xl font-bold text-foreground">
                    {communityStats.total_repo_scans.toLocaleString()}
                  </p>
                </div>
                <div>
                  <div className="flex items-center justify-center gap-2 mb-1">
                    <Shield className="w-4 h-4 text-muted-foreground" />
                    <span className="text-xs text-muted-foreground uppercase tracking-wider">Avg Grade</span>
                  </div>
                  <p className={`text-2xl font-bold ${communityStats.avg_grade ? (GRADE_CONFIGS[communityStats.avg_grade]?.color || "text-foreground") : "text-foreground"}`}>
                    {communityStats.avg_grade || "—"}
                  </p>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </div>

      {/* Footer */}
      <footer className="border-t border-white/8 mt-16 py-6 px-6">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-4 text-xs text-muted-foreground">
          <span>© 2026 Trust Security</span>
          <div className="flex gap-5">
            <Link href="/pricing" className="hover:text-foreground transition-colors">Pricing</Link>
            <Link href="/terms" className="hover:text-foreground transition-colors">Terms</Link>
            <Link href="/privacy" className="hover:text-foreground transition-colors">Privacy</Link>
          </div>
        </div>
      </footer>

      <UpgradeModal open={upgradeOpen} onClose={() => setUpgradeOpen(false)} />
    </div>
  );
}
