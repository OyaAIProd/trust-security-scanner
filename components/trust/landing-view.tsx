"use client";

import React from "react"

import { useState, useCallback, useEffect } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { Shield, ShieldCheck, Github, Globe, Sparkles, Lock, Zap, Bot, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { validateUrl, validateGitHubUrl } from "@/lib/validators";
import { AuthButton } from "@/components/trust/AuthButton";
import { UpgradeModal } from "@/components/trust/UpgradeModal";
import { NotificationToggle } from "@/components/trust/NotificationToggle";
import type { SubscriptionState } from "@/lib/subscription";
import dynamic from "next/dynamic";

const GridScan = dynamic(
  () => import("@/components/trust/GridScan").then((mod) => mod.GridScan),
  { ssr: false }
);
import ShinyText from "@/components/ui/ShinyText";

// Scan history is now stored server-side (DB) via user_id.

interface NotificationProps {
  permission: "default" | "granted" | "denied";
  enabled: boolean;
  onToggle: () => void;
  showDeniedGuide?: boolean;
  isIncognito?: boolean;
  onDismissGuide?: () => void;
  onRecheckPermission?: () => void;
  onSendTest?: () => void;
  testSent?: boolean;
}

interface LandingViewProps {
  onStartScan: (target: string) => void | Promise<void>;
  onStartRepoScan?: (repoUrl: string, branch?: string) => void | Promise<void>;
  onViewReport?: (scanId: string) => void;
  onViewRepoReport?: (scanId: string) => void;
  subscription: SubscriptionState;
  notificationProps?: NotificationProps;
}

export function LandingView({ onStartScan, onStartRepoScan, subscription, notificationProps }: LandingViewProps) {
  const [inputValue, setInputValue] = useState("");
  const [isFocused, setIsFocused] = useState(false);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [scanTab, setScanTab] = useState<"url" | "github">("url");
  const [branchValue, setBranchValue] = useState("");
  const [showLowerSections, setShowLowerSections] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      // Show lower sections when scrolled past ~60% of viewport height
      setShowLowerSections(window.scrollY > window.innerHeight * 0.5);
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const handleInputChange = useCallback((value: string) => {
    setInputValue(value);
    if (urlError) setUrlError(null);
  }, [urlError]);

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
      onStartRepoScan?.(inputValue.trim(), branchValue.trim() || "");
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
      <header className="relative z-20 flex items-center justify-between px-4 sm:px-6 py-4 md:px-12">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.3 }}
          className="flex items-center gap-2"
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
          className="flex items-center gap-2"
        >
          {notificationProps && (
            <NotificationToggle
              permission={notificationProps.permission}
              enabled={notificationProps.enabled}
              onToggle={notificationProps.onToggle}
              showDeniedGuide={notificationProps.showDeniedGuide}
              isIncognito={notificationProps.isIncognito}
              onDismissGuide={notificationProps.onDismissGuide}
              onRecheckPermission={notificationProps.onRecheckPermission}
              onSendTest={notificationProps.onSendTest}
              testSent={notificationProps.testSent}
            />
          )}
          <AuthButton initialUser={subscription.user} initialPlan={subscription.plan} />
          {subscription.plan !== "pro" && subscription.user && (
            <Button
              size="sm"
              onClick={() => setUpgradeOpen(true)}
              className="bg-neon-cyan text-black hover:bg-neon-cyan/90 font-semibold"
            >
              Go Pro
            </Button>
          )}
        </motion.nav>
      </header>

      {/* Hero Section */}
      <div className="flex-1 flex flex-col items-center justify-center px-4 sm:px-6 py-12 md:py-20 relative z-10 overflow-hidden">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.1 }}
          className="text-center max-w-4xl mx-auto w-full"
        >
          {/* Trust badge */}
          <span
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-neon-cyan/30 bg-neon-cyan/5 text-neon-cyan text-xs font-medium mb-8 min-h-[44px]"
          >
            <ShieldCheck className="w-3 h-3" />
            10,000+ vulnerability templates — 0 install required
          </span>

          {/* Headline */}
          <h1 className="text-3xl sm:text-4xl md:text-6xl lg:text-7xl font-bold tracking-tight text-foreground mb-6 text-balance">
            <ShinyText
              text="AI-Native"
              speed={3}
              delay={0.5}
              color="#00f3ff"
              shineColor="#ffffff"
              spread={120}
              direction="left"
              className="neon-text"
            />{" "}
            <ShinyText
              text="Security"
              speed={4}
              delay={1.5}
              color="#b8c5d3"
              shineColor="#e0f4ff"
              spread={120}
              direction="right"
            />
            <br className="hidden md:block" />
            {" "}
            <ShinyText
              text="for Indie Devs"
              speed={4}
              delay={2.5}
              color="#b8c5d3"
              shineColor="#e0f4ff"
              spread={120}
              direction="left"
            />
          </h1>

          {/* Subheadline */}
          <motion.p
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.15 }}
            className="text-base sm:text-lg max-w-xl mx-auto mb-8 leading-relaxed"
          >
            <span className="text-foreground/70 font-medium tracking-wide">Only need URL</span>
            <br />
            <ShinyText
              text="10,000+ vulnerabilities checked in 1 minute."
              speed={5}
              delay={3.5}
              color="#7dd3d8"
              shineColor="#00f3ff"
              spread={120}
              direction="left"
            />
          </motion.p>

          {/* Scan Tab Switcher */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.2 }}
            className="flex gap-1 glass rounded-md sm:rounded-lg p-0.5 sm:p-1 w-fit mx-auto mb-4"
            role="tablist"
            aria-label="Scan type"
          >
            <button
              onClick={() => handleTabSwitch("url")}
              role="tab"
              aria-selected={scanTab === "url"}
              aria-controls="scan-input-panel"
              className={`flex items-center gap-2 px-4 py-2 rounded-md text-xs sm:text-sm font-medium transition-colors min-h-[36px] sm:min-h-[44px] ${
                scanTab === "url"
                  ? "bg-neon-cyan/20 text-neon-cyan"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Globe className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
              URL Scan
            </button>
            <button
              onClick={() => handleTabSwitch("github")}
              role="tab"
              aria-selected={scanTab === "github"}
              aria-controls="scan-input-panel"
              className={`flex items-center gap-2 px-4 py-2 rounded-md text-xs sm:text-sm font-medium transition-colors min-h-[36px] sm:min-h-[44px] ${
                scanTab === "github"
                  ? "bg-neon-cyan/20 text-neon-cyan"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Github className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
              GitHub Repo
            </button>
          </motion.div>

          {/* Input Area */}
          <form onSubmit={handleSubmit} className="w-full max-w-2xl mx-auto" id="scan-input-panel" role="tabpanel" aria-label={scanTab === "github" ? "GitHub repository scan" : "URL scan"}>
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.25 }}
              className={`relative glass-strong rounded-xl sm:rounded-2xl p-2 transition-all duration-300 ${
                isFocused ? "neon-border neon-glow" : "scan-input-idle"
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <div className="flex items-center gap-2 flex-1 min-w-0">
                  <div className="flex items-center gap-2 px-4 py-2 text-muted-foreground shrink-0">
                    {scanTab === "github" ? (
                      <Github className="w-4 h-4 sm:w-5 sm:h-5" />
                    ) : (
                      <Globe className="w-4 h-4 sm:w-5 sm:h-5" />
                    )}
                  </div>
                  {subscription.plan === "free" && (
                    <span className={`text-sm sm:text-lg font-semibold tabular-nums shrink-0 ${
                      scanTab === "github"
                        ? subscription.repoScansUsed >= subscription.repoScansLimit ? "text-red-400" : "text-muted-foreground"
                        : subscription.urlScansUsed >= subscription.urlScansLimit ? "text-red-400" : "text-muted-foreground"
                    }`}>
                      ({scanTab === "github"
                        ? `${subscription.repoScansUsed}/${subscription.repoScansLimit}`
                        : `${subscription.urlScansUsed}/${subscription.urlScansLimit}`})
                    </span>
                  )}
                  <input
                    type="text"
                    value={inputValue}
                    onChange={(e) => handleInputChange(e.target.value)}
                    onFocus={() => setIsFocused(true)}
                    onBlur={() => setIsFocused(false)}
                    placeholder={
                      scanTab === "github"
                        ? "owner/repo or github.com/..."
                        : "Enter URL to scan..."
                    }
                    aria-label={scanTab === "github" ? "GitHub repository URL or owner/repo" : "URL to scan"}
                    className="flex-1 min-w-0 bg-transparent border-none outline-none text-foreground placeholder:text-muted-foreground text-sm sm:text-lg py-2"
                  />
                </div>
                <Button
                  type="submit"
                  disabled={!inputValue.trim() || !isInputValid || subscription.loading || (subscription.plan === "free" && (scanTab === "github" ? subscription.repoScansUsed >= subscription.repoScansLimit : subscription.urlScansUsed >= subscription.urlScansLimit))}
                  aria-label="Start security scan"
                  className="bg-neon-cyan text-background hover:bg-neon-cyan/90 font-semibold px-6 py-2 sm:py-4 rounded-lg sm:rounded-xl text-sm sm:text-base disabled:opacity-50 disabled:cursor-not-allowed w-full sm:w-auto shrink-0 min-h-[40px] sm:min-h-[48px]"
                >
                  {subscription.loading ? (
                    <>
                      <div className="w-4 h-4 mr-2 border-2 border-background/30 border-t-background rounded-full animate-spin" />
                      Loading...
                    </>
                  ) : (
                    <>
                      <Zap className="w-5 h-5 mr-2" />
                      Start Free Scan
                    </>
                  )}
                </Button>
              </div>
            </motion.div>

            {/* Branch input for GitHub tab */}
            <AnimatePresence>
              {scanTab === "github" && (
                <motion.div
                  key="branch-input"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.25 }}
                  className="overflow-hidden"
                >
                  <div className="mt-2 flex items-center gap-2">
                    <div className="flex items-center gap-2 max-w-xs shrink-0">
                      <span className="text-xs text-muted-foreground whitespace-nowrap">Branch:</span>
                      <input
                        type="text"
                        value={branchValue}
                        onChange={(e) => setBranchValue(e.target.value)}
                        placeholder="default branch"
                        aria-label="Git branch name"
                        className="glass rounded-lg px-4 py-2 text-sm bg-transparent border border-white/10 outline-none text-foreground placeholder:text-muted-foreground focus:border-neon-cyan/30 transition-colors w-full"
                      />
                    </div>
                    {!subscription.user && (
                      <span className="text-xs flex items-center gap-1 ml-auto shrink-0" style={{ color: "#b8c5d3" }}>
                        <Lock className="w-3 h-3 shrink-0" />
                        <span className="hidden sm:inline">Sign in with GitHub to scan repositories</span>
                        <span className="sm:hidden">Sign in to scan</span>
                      </span>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {urlError && (
              <p className="text-red-400 text-sm mt-2" role="alert">{urlError}</p>
            )}
          </form>

          {/* Quick examples */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.3, delay: 0.3 }}
            className="flex flex-wrap items-center justify-center gap-2 sm:gap-3 mt-2 sm:mt-3"
          >
            <span className="text-xs sm:text-sm text-foreground/70 font-medium">Try</span>
            {(scanTab === "github"
              ? [
                  "expressjs/express",
                  "sindresorhus/got",
                ]
              : [
                  "http://testphp.vulnweb.com",
                  "https://juice-shop.herokuapp.com",
                ]
            ).map((example, idx) => (
              <button
                key={example}
                type="button"
                onClick={() => handleInputChange(example)}
                className={`text-xs sm:text-sm px-3 py-1.5 rounded-lg border border-neon-cyan/20 text-neon-cyan/80 hover:text-neon-cyan hover:border-neon-cyan/40 hover:bg-neon-cyan/5 cursor-pointer transition-colors min-h-[36px] sm:min-h-[44px] items-center ${
                  idx > 0 ? "hidden sm:inline-flex" : "inline-flex"
                }`}
              >
                {example}
              </button>
            ))}
          </motion.div>
        </motion.div>

        {/* Feature Cards */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.35 }}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6 max-w-5xl mx-auto mt-8 sm:mt-16 w-full"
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
              title: "AI Fix + Auto PR",
              description:
                "AI analyzes root cause, generates fix code, and creates a GitHub PR — all in one click.",
              cta: null,
            },
            {
              icon: Bot,
              title: "MCP Agent",
              description:
                "Integrate Trust into Claude Code or Cursor. Run scans without leaving your IDE.",
              cta: { label: "Set Up →", href: "/mcp" },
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
                <Link
                  href={feature.cta.href}
                  className="mt-4 text-xs text-neon-cyan hover:underline underline-offset-2 text-left transition-colors py-2 min-h-[44px] inline-flex items-center"
                >
                  {feature.cta.label}
                </Link>
              )}
            </div>
          ))}
        </motion.div>

        {/* Lower Sections — fade in on scroll, fade out at top */}
        <motion.div
          animate={{ opacity: showLowerSections ? 1 : 0, y: showLowerSections ? 0 : 40 }}
          transition={{ duration: 0.5, ease: "easeOut" }}
          className={showLowerSections ? "" : "pointer-events-none"}
        >

        {/* How It Works */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: false }}
          transition={{ duration: 0.5 }}
          className="max-w-5xl mx-auto mt-20 sm:mt-28 w-full"
        >
          <h2 className="text-2xl sm:text-3xl font-bold text-foreground text-center mb-10">
            How It Works
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
            {[
              {
                icon: Globe,
                step: "1",
                title: "Enter URL or Repo",
                description: "Paste any website URL or GitHub repository. No setup, no CLI, no config files.",
              },
              {
                icon: Shield,
                step: "2",
                title: "AI Scans 10,000+ Patterns",
                description: "Nuclei DAST, Semgrep SAST, Gitleaks secrets, and dependency audit — all at once.",
              },
              {
                icon: Zap,
                step: "3",
                title: "Get Fix Code + PR",
                description: "AI generates fix code with before/after diffs and can open a GitHub PR automatically.",
              },
            ].map((item, i) => (
              <motion.div
                key={item.step}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: false }}
                transition={{ duration: 0.4, delay: i * 0.1 }}
                className="glass rounded-2xl p-6 text-center flex flex-col items-center"
              >
                <div className="w-12 h-12 rounded-xl bg-neon-cyan/10 flex items-center justify-center mb-4">
                  <item.icon className="w-6 h-6 text-neon-cyan" />
                </div>
                <span className="text-xs text-neon-cyan font-semibold mb-1">Step {item.step}</span>
                <h3 className="text-lg font-semibold text-foreground mb-2">{item.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{item.description}</p>
              </motion.div>
            ))}
          </div>
        </motion.div>

        {/* Comparison Table */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: false }}
          transition={{ duration: 0.5 }}
          className="max-w-5xl mx-auto mt-20 sm:mt-28 w-full"
        >
          <h2 className="text-2xl sm:text-3xl font-bold text-foreground text-center mb-10">
            Trust vs. Alternatives
          </h2>
          <div className="overflow-x-auto rounded-2xl">
            <table className="w-full min-w-[600px] glass rounded-2xl text-sm">
              <thead>
                <tr className="border-b border-white/10">
                  <th className="text-left p-4 text-muted-foreground font-medium">Feature</th>
                  <th className="p-4 text-neon-cyan font-semibold">Trust</th>
                  <th className="p-4 text-muted-foreground font-medium">GitHub Copilot</th>
                  <th className="p-4 text-muted-foreground font-medium">Cursor</th>
                  <th className="p-4 text-muted-foreground font-medium">Snyk</th>
                </tr>
              </thead>
              <tbody>
                {[
                  { feature: "Vulnerability Scan", trust: true, copilot: false, cursor: false, snyk: true },
                  { feature: "Secret Detection", trust: true, copilot: false, cursor: false, snyk: true },
                  { feature: "AI Fix Code", trust: true, copilot: true, cursor: true, snyk: false },
                  { feature: "Auto-Fix PR", trust: true, copilot: false, cursor: false, snyk: false },
                  { feature: "Scheduled Scans", trust: true, copilot: false, cursor: false, snyk: true },
                  { feature: "MCP / IDE Integration", trust: true, copilot: false, cursor: false, snyk: false },
                  { feature: "Free Tier", trust: true, copilot: false, cursor: false, snyk: true },
                ].map((row) => (
                  <tr key={row.feature} className="border-b border-white/5 last:border-b-0">
                    <td className="p-4 text-foreground font-medium">{row.feature}</td>
                    <td className="p-4 text-center">
                      {row.trust ? <CheckCircle2 className="w-5 h-5 text-neon-cyan mx-auto" /> : <span className="text-white/20">—</span>}
                    </td>
                    <td className="p-4 text-center">
                      {row.copilot ? <CheckCircle2 className="w-5 h-5 text-white/40 mx-auto" /> : <span className="text-white/20">—</span>}
                    </td>
                    <td className="p-4 text-center">
                      {row.cursor ? <CheckCircle2 className="w-5 h-5 text-white/40 mx-auto" /> : <span className="text-white/20">—</span>}
                    </td>
                    <td className="p-4 text-center">
                      {row.snyk ? <CheckCircle2 className="w-5 h-5 text-white/40 mx-auto" /> : <span className="text-white/20">—</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-center mt-6">
            <Link
              href="/why-trust"
              className="text-sm text-foreground/80 hover:text-neon-cyan transition-colors inline-flex items-center gap-1.5"
            >
              <span className="underline underline-offset-4 decoration-inherit">Learn more about our security approach</span>
              <span aria-hidden="true" className="no-underline">→</span>
            </Link>
          </p>
        </motion.div>

        {/* Social Proof Stats */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: false }}
          transition={{ duration: 0.5 }}
          className="max-w-5xl mx-auto mt-20 sm:mt-28 w-full"
        >
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
            {[
              { value: "10,000+", label: "Vulnerability Templates" },
              { value: "37+", label: "Detection Patterns" },
              { value: "8", label: "MCP Tools" },
              { value: "<2 min", label: "Average Scan Time" },
            ].map((stat, i) => (
              <motion.div
                key={stat.label}
                initial={{ opacity: 0, scale: 0.95 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: false }}
                transition={{ duration: 0.4, delay: i * 0.08 }}
                className="glass rounded-2xl p-6 text-center"
              >
                <div className="text-2xl sm:text-3xl font-bold text-neon-cyan mb-1">{stat.value}</div>
                <div className="text-xs sm:text-sm text-muted-foreground">{stat.label}</div>
              </motion.div>
            ))}
          </div>
        </motion.div>

        {/* Bottom CTA */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: false }}
          transition={{ duration: 0.5 }}
          className="max-w-3xl mx-auto mt-20 sm:mt-28 mb-8 w-full text-center"
        >
          <h2 className="text-2xl sm:text-4xl font-bold text-foreground mb-4">
            Ship Fast. Ship Secure.
          </h2>
          <p className="text-muted-foreground mb-8">
            Start your first free scan in 30 seconds
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Button
              onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
              className="bg-neon-cyan text-background hover:bg-neon-cyan/90 font-semibold px-8 py-3 rounded-xl text-base min-h-[48px]"
            >
              <Zap className="w-5 h-5 mr-2" />
              Start Free Scan ↑
            </Button>
            <Link
              href="/pricing"
              className="inline-flex items-center px-6 py-3 rounded-xl border border-neon-cyan/30 text-neon-cyan text-sm font-medium hover:bg-neon-cyan/10 hover:border-neon-cyan/50 transition-colors min-h-[48px]"
            >
              View Pricing →
            </Link>
          </div>
        </motion.div>

        </motion.div>
        {/* End Lower Sections wrapper */}

      </div>

      {/* Footer */}
      <footer className="border-t border-white/8 mt-16 py-4 sm:py-6 px-4 sm:px-6">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-4 text-xs text-muted-foreground">
          <span>© 2026 Trust Security</span>
          <div className="flex gap-2 sm:gap-4">
            <Link href="/pricing" className="hover:text-foreground transition-colors py-2 px-4 min-h-[44px] inline-flex items-center">Pricing</Link>
            <Link href="/why-trust" className="hover:text-foreground transition-colors py-2 px-4 min-h-[44px] inline-flex items-center">Why Trust</Link>
            <Link href="/terms" className="hover:text-foreground transition-colors py-2 px-4 min-h-[44px] inline-flex items-center">Terms</Link>
            <Link href="/privacy" className="hover:text-foreground transition-colors py-2 px-4 min-h-[44px] inline-flex items-center">Privacy</Link>
          </div>
        </div>
      </footer>

      <UpgradeModal open={upgradeOpen} onClose={() => setUpgradeOpen(false)} />
    </div>
  );
}
