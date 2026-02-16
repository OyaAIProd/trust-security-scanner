"use client";

import React from "react"

import { useState, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import { Shield, Github, Globe, Sparkles, Lock, Zap, Bot, ArrowRight, Clock, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getRecentScans, getRecentRepoScans } from "@/lib/api";
import { GRADE_CONFIGS } from "@/lib/types";
import type { RecentScanItem, RecentRepoScanItem } from "@/lib/types";

function validateUrl(url: string): { valid: boolean; error?: string } {
  const trimmed = url.trim();
  if (!trimmed) return { valid: false };

  // Extract hostname from URL or raw domain
  let hostname = trimmed;
  try {
    // If it looks like a URL with protocol, parse it
    if (/^https?:\/\//i.test(trimmed)) {
      hostname = new URL(trimmed).hostname;
    } else if (trimmed.includes("/")) {
      // Has a path but no protocol - try adding one for parsing
      hostname = new URL("https://" + trimmed).hostname;
    }
  } catch {
    // Not a valid URL format, treat the whole string as hostname
  }

  // Must contain a dot (domain-like)
  if (!hostname.includes(".")) {
    return { valid: false, error: "Please enter a valid domain or URL (e.g., example.com)" };
  }

  // Block localhost
  const lower = hostname.toLowerCase();
  if (lower === "localhost" || lower === "0.0.0.0") {
    return { valid: false, error: "Internal addresses are not allowed" };
  }

  // Block internal/private IPs
  const ipMatch = hostname.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipMatch) {
    const [, a, b] = ipMatch.map(Number);
    if (
      a === 127 ||                           // 127.*
      a === 10 ||                            // 10.*
      (a === 172 && b >= 16 && b <= 31) ||   // 172.16-31.*
      (a === 192 && b === 168) ||            // 192.168.*
      (a === 169 && b === 254)               // 169.254.*
    ) {
      return { valid: false, error: "Internal/private IP addresses are not allowed" };
    }
  }

  return { valid: true };
}

function validateGitHubUrl(input: string): { valid: boolean; error?: string } {
  const trimmed = input.trim();
  if (!trimmed) return { valid: false };
  // Accept owner/repo format
  if (/^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+$/.test(trimmed)) return { valid: true };
  try {
    const url = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`);
    if (url.hostname === "github.com") {
      const parts = url.pathname.split("/").filter(Boolean);
      if (parts.length >= 2) return { valid: true };
    }
  } catch {}
  return { valid: false, error: "Enter a valid GitHub repo (e.g., owner/repo)" };
}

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

function getMyScanIds(): string[] {
  try {
    const stored = localStorage.getItem(SCAN_HISTORY_KEY);
    return stored ? JSON.parse(stored) : [];
  } catch {
    return [];
  }
}

function formatTimeAgo(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return "just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return date.toLocaleDateString();
}

function getTotalVulns(summary?: { critical: number; high: number; medium: number; low: number; info: number }): number {
  if (!summary) return 0;
  return summary.critical + summary.high + summary.medium + summary.low + summary.info;
}

interface LandingViewProps {
  onStartScan: (target: string) => void | Promise<void>;
  onStartRepoScan?: (repoUrl: string, branch: string) => void | Promise<void>;
  onNavigateToMcp?: () => void;
  onViewReport?: (scanId: string) => void;
  onViewRepoReport?: (scanId: string) => void;
}

export function LandingView({ onStartScan, onStartRepoScan, onNavigateToMcp, onViewReport, onViewRepoReport }: LandingViewProps) {
  const [inputValue, setInputValue] = useState("");
  const [isFocused, setIsFocused] = useState(false);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [recentScans, setRecentScans] = useState<RecentScanItem[]>([]);
  const [historyTab, setHistoryTab] = useState<"all" | "mine">("all");
  const [myScanIds, setMyScanIds] = useState<string[]>([]);
  const [scanTab, setScanTab] = useState<"url" | "github">("url");
  const [branchValue, setBranchValue] = useState("main");
  const [recentRepoScans, setRecentRepoScans] = useState<RecentRepoScanItem[]>([]);

  const handleInputChange = useCallback((value: string) => {
    setInputValue(value);
    if (urlError) setUrlError(null);
  }, [urlError]);

  useEffect(() => {
    setMyScanIds(getMyScanIds());
    getRecentScans(20)
      .then((res) => setRecentScans(res.scans))
      .catch(() => {});
    getRecentRepoScans(20)
      .then((res) => setRecentRepoScans(res.scans))
      .catch(() => {});
  }, []);

  const displayedScans = historyTab === "mine"
    ? recentScans.filter((s) => myScanIds.includes(s.scan_id))
    : recentScans;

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
      {/* Header */}
      <header className="relative z-10 flex items-center justify-between px-6 py-4 md:px-12">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.3 }}
          className="flex items-center gap-3"
        >
          <div className="relative">
            <Shield className="w-8 h-8 text-[#00f3ff]" />
            <div className="absolute inset-0 w-8 h-8 bg-[#00f3ff]/30 blur-lg" />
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
          <Button
            variant="outline"
            size="sm"
            onClick={onNavigateToMcp}
            aria-label="Navigate to MCP Agent"
            className="border-[#00f3ff]/30 text-[#00f3ff] hover:bg-[#00f3ff]/10 hover:border-[#00f3ff]/50 bg-transparent"
          >
            <Bot className="w-4 h-4 mr-2" />
            MCP Agent
            <ArrowRight className="w-4 h-4 ml-2" />
          </Button>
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
          {/* Badge */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.3, delay: 0.15 }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full glass mb-8"
          >
            <Sparkles className="w-4 h-4 text-[#00f3ff]" />
            <span className="text-sm text-muted-foreground">
              AI-Powered Security Analysis
            </span>
          </motion.div>

          {/* Headline */}
          <h1 className="text-4xl md:text-6xl lg:text-7xl font-bold tracking-tight text-foreground mb-4 text-balance">
            Secure Your Vibe:{" "}
            <span className="text-[#00f3ff] neon-text">AI-Native</span> Security
            for Indie Devs
          </h1>

          <p className="text-base md:text-lg text-[#00f3ff]/80 font-medium max-w-2xl mx-auto mb-3">
            바이브 코더를 위한 무료 AI 보안 스캐너 — 30초 만에 취약점 발견
          </p>

          <p className="text-lg md:text-xl text-muted-foreground max-w-2xl mx-auto mb-12 text-pretty">
            Scan your repositories and URLs for vulnerabilities, API leaks, and
            privacy risks. Get AI-powered fixes in seconds.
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
                  ? "bg-[#00f3ff]/20 text-[#00f3ff]"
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
                  ? "bg-[#00f3ff]/20 text-[#00f3ff]"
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
                  className="bg-[#00f3ff] text-background hover:bg-[#00f3ff]/90 font-semibold px-6 py-6 rounded-xl disabled:opacity-50 disabled:cursor-not-allowed"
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
                  className="glass rounded-lg px-3 py-1.5 text-sm bg-transparent border border-white/10 outline-none text-foreground placeholder:text-muted-foreground focus:border-[#00f3ff]/30 transition-colors w-full"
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
                    className="text-sm text-[#00f3ff]/70 hover:text-[#00f3ff] underline underline-offset-2 cursor-pointer transition-colors"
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
                    className="text-sm text-[#00f3ff]/70 hover:text-[#00f3ff] underline underline-offset-2 cursor-pointer transition-colors"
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
          className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-5xl mx-auto mt-20 px-4"
        >
          {[
            {
              icon: Shield,
              title: "Vulnerability Scanning",
              description:
                "Deep analysis of your codebase for security vulnerabilities using AI-powered detection.",
            },
            {
              icon: Lock,
              title: "API Key Detection",
              description:
                "Find exposed secrets, API keys, and credentials before they become a breach.",
            },
            {
              icon: Sparkles,
              title: "AI Fix Assistant",
              description:
                "Get instant, AI-generated fixes with explanations tailored for developers.",
            },
          ].map((feature) => (
            <div
              key={feature.title}
              className="glass rounded-2xl p-6 hover:bg-white/[0.04] transition-colors group"
            >
              <div className="w-12 h-12 rounded-xl bg-[#00f3ff]/10 flex items-center justify-center mb-4 group-hover:bg-[#00f3ff]/20 transition-colors">
                <feature.icon className="w-6 h-6 text-[#00f3ff]" />
              </div>
              <h3 className="text-lg font-semibold text-foreground mb-2">
                {feature.title}
              </h3>
              <p className="text-sm text-muted-foreground leading-relaxed">
                {feature.description}
              </p>
            </div>
          ))}
        </motion.div>

        {/* Recent Scans Section */}
        {recentScans.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.4 }}
            className="w-full max-w-5xl mx-auto mt-20 px-4"
          >
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-3">
                <Clock className="w-5 h-5 text-[#00f3ff]" />
                <h2 className="text-xl font-semibold text-foreground">Recent Scans</h2>
              </div>
              <div className="flex gap-1 glass rounded-lg p-1" role="tablist" aria-label="Scan history filter">
                <button
                  onClick={() => setHistoryTab("all")}
                  role="tab"
                  aria-selected={historyTab === "all"}
                  className={`px-3 py-1.5 rounded-md text-sm transition-colors ${
                    historyTab === "all"
                      ? "bg-[#00f3ff]/20 text-[#00f3ff]"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  All
                </button>
                <button
                  onClick={() => setHistoryTab("mine")}
                  role="tab"
                  aria-selected={historyTab === "mine"}
                  className={`px-3 py-1.5 rounded-md text-sm transition-colors ${
                    historyTab === "mine"
                      ? "bg-[#00f3ff]/20 text-[#00f3ff]"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  My Scans
                </button>
              </div>
            </div>

            {displayedScans.length === 0 ? (
              <div className="glass rounded-2xl p-8 text-center">
                <p className="text-muted-foreground text-sm">
                  {historyTab === "mine"
                    ? "No scans yet. Start your first scan above!"
                    : "No recent scans available."}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
                {displayedScans.slice(0, 5).map((scan, index) => {
                  const gradeConfig = scan.grade ? GRADE_CONFIGS[scan.grade] : null;
                  const totalVulns = getTotalVulns(scan.summary);
                  return (
                    <button
                      key={scan.scan_id}
                      onClick={() => onViewReport?.(scan.scan_id)}
                      aria-label={`View report for ${scan.target_url.replace(/^https?:\/\//, "")}${scan.grade ? `, grade ${scan.grade}` : ""}`}
                      className="glass rounded-2xl p-5 text-left hover:bg-white/[0.04] transition-all group cursor-pointer"
                    >
                      <div className="flex items-start justify-between mb-3">
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-foreground truncate" title={scan.target_url}>
                            {scan.target_url.replace(/^https?:\/\//, "")}
                          </p>
                          <p className="text-xs text-muted-foreground mt-1">
                            {formatTimeAgo(scan.created_at)}
                          </p>
                        </div>
                        <ExternalLink className="w-4 h-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0 ml-2" />
                      </div>

                      <div className="flex items-end justify-between">
                        <div>
                          {scan.grade && (
                            <span className={`text-2xl font-bold ${gradeConfig?.color || "text-gray-400"}`}>
                              {scan.grade}
                            </span>
                          )}
                          {scan.score !== undefined && scan.score !== null && (
                            <span className="text-xs text-muted-foreground ml-1.5">
                              {scan.score}/100
                            </span>
                          )}
                        </div>
                        <div className="text-right">
                          <span className="text-xs text-muted-foreground">
                            {totalVulns} {totalVulns === 1 ? "issue" : "issues"}
                          </span>
                          {scan.summary && (scan.summary.critical > 0 || scan.summary.high > 0) && (
                            <div className="flex gap-1 mt-1 justify-end">
                              {scan.summary.critical > 0 && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-500/20 text-red-400">
                                  {scan.summary.critical}C
                                </span>
                              )}
                              {scan.summary.high > 0 && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-400/20 text-red-300">
                                  {scan.summary.high}H
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </motion.div>
        )}

        {/* Recent Repo Scans Section */}
        {recentRepoScans.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.45 }}
            className="w-full max-w-5xl mx-auto mt-12 px-4"
          >
            <div className="flex items-center gap-3 mb-6">
              <Github className="w-5 h-5 text-[#00f3ff]" />
              <h2 className="text-xl font-semibold text-foreground">Recent Repo Scans</h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
              {recentRepoScans.slice(0, 5).map((scan, index) => {
                const gradeConfig = scan.grade ? GRADE_CONFIGS[scan.grade] : null;
                const totalVulns = scan.summary
                  ? scan.summary.critical + scan.summary.high + scan.summary.medium + scan.summary.low + scan.summary.info
                  : 0;
                return (
                  <button
                    key={scan.scan_id}
                    onClick={() => onViewRepoReport?.(scan.scan_id)}
                    aria-label={`View repo report for ${scan.repo_name}${scan.grade ? `, grade ${scan.grade}` : ""}`}
                    className="glass rounded-2xl p-5 text-left hover:bg-white/[0.04] transition-all group cursor-pointer"
                  >
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-foreground truncate" title={scan.repo_name}>
                          {scan.repo_name}
                        </p>
                        <p className="text-xs text-muted-foreground mt-1">
                          {scan.branch} &middot; {formatTimeAgo(scan.created_at)}
                        </p>
                      </div>
                      <ExternalLink className="w-4 h-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0 ml-2" />
                    </div>

                    <div className="flex items-end justify-between">
                      <div>
                        {scan.grade && (
                          <span className={`text-2xl font-bold ${gradeConfig?.color || "text-gray-400"}`}>
                            {scan.grade}
                          </span>
                        )}
                        {scan.score !== undefined && scan.score !== null && (
                          <span className="text-xs text-muted-foreground ml-1.5">
                            {scan.score}/100
                          </span>
                        )}
                      </div>
                      <div className="text-right">
                        <span className="text-xs text-muted-foreground">
                          {totalVulns} {totalVulns === 1 ? "issue" : "issues"}
                        </span>
                        {scan.summary && (scan.summary.critical > 0 || scan.summary.high > 0) && (
                          <div className="flex gap-1 mt-1 justify-end">
                            {scan.summary.critical > 0 && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-500/20 text-red-400">
                                {scan.summary.critical}C
                              </span>
                            )}
                            {scan.summary.high > 0 && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-400/20 text-red-300">
                                {scan.summary.high}H
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
}
