"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Shield,
  AlertTriangle,
  Key,
  Eye,
  ChevronDown,
  ChevronUp,
  Check,
  Award,
  Bot,
  ArrowRight,
  Sparkles,
  Loader2,
  Copy,
  ExternalLink,
  Search,
  Share2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AppState } from "@/app/page";
import type {
  ScanResult,
  NucleiVulnerability,
  VulnerabilityWithAnalysis,
  Severity,
} from "@/lib/types";
import { SEVERITY_CONFIGS, GRADE_CONFIGS } from "@/lib/types";
import { analyzeVulnerabilities, generateBadge, markAsFixed, type BadgeResponse } from "@/lib/api";

interface DashboardViewProps {
  scanResult: ScanResult | null;
  onNavigate: (state: AppState) => void;
  onNewScan: () => void;
}

// Extended vulnerability type for UI state
interface UIVulnerability extends NucleiVulnerability {
  description?: string;
  before_code?: string;
  after_code?: string;
  fix_steps?: string[];
  fixed?: boolean;
}

export function DashboardView({ scanResult, onNavigate, onNewScan }: DashboardViewProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [vulns, setVulns] = useState<UIVulnerability[]>(
    scanResult?.vulnerabilities?.map((v) => ({ ...v, fixed: v.is_fixed || false })) || []
  );
  const [analyzingIds, setAnalyzingIds] = useState<Set<string>>(new Set());
  const [isAnalyzingAll, setIsAnalyzingAll] = useState(false);
  const [badge, setBadge] = useState<BadgeResponse | null>(null);
  const [isGeneratingBadge, setIsGeneratingBadge] = useState(false);
  const [copiedAfterCode, setCopiedAfterCode] = useState<string | null>(null);
  const [severityFilter, setSeverityFilter] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [copiedShareLink, setCopiedShareLink] = useState(false);

  const score = scanResult?.score ?? 68;
  const grade = scanResult?.grade ?? "B-";
  const summary = scanResult?.summary;

  // Calculate summary cards from actual data
  const summaryCards = [
    {
      icon: AlertTriangle,
      title: "Critical Issues",
      count: (summary?.critical || 0) + (summary?.high || 0),
      color: "text-red-400",
      bgColor: "bg-red-400/10",
      borderColor: "border-red-400/20",
    },
    {
      icon: Key,
      title: "Medium Risk",
      count: summary?.medium || 0,
      color: "text-yellow-400",
      bgColor: "bg-yellow-400/10",
      borderColor: "border-yellow-400/20",
    },
    {
      icon: Eye,
      title: "Info Items",
      count: (summary?.low || 0) + (summary?.info || 0),
      color: "text-blue-400",
      bgColor: "bg-blue-400/10",
      borderColor: "border-blue-400/20",
    },
  ];

  const handleApplyFix = async (id: string) => {
    // Optimistic update
    setVulns((prev) =>
      prev.map((v) => (v.id === id ? { ...v, fixed: true } : v))
    );

    try {
      await markAsFixed(id);
    } catch (error) {
      console.error("Failed to mark as fixed:", error);
      // Revert on failure
      setVulns((prev) =>
        prev.map((v) => (v.id === id ? { ...v, fixed: false } : v))
      );
    }
  };

  const handleGenerateBadge = async () => {
    if (!scanResult?.scan_id) return;

    setIsGeneratingBadge(true);
    try {
      const response = await generateBadge(scanResult.scan_id);
      setBadge(response);
    } catch (error) {
      console.error("Failed to generate badge:", error);
    } finally {
      setIsGeneratingBadge(false);
    }
  };

  const handleCopyAfterCode = async (vulnId: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedAfterCode(vulnId);
      setTimeout(() => setCopiedAfterCode(null), 2000);
    } catch (error) {
      console.error("Failed to copy:", error);
    }
  };

  const handleShareReport = async () => {
    if (!scanResult?.scan_id) return;
    const url = `${window.location.origin}/report/${scanResult.scan_id}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedShareLink(true);
      setTimeout(() => setCopiedShareLink(false), 2000);
    } catch (error) {
      console.error("Failed to copy share link:", error);
    }
  };

  const handleAnalyzeVulnerability = async (vulnId: string) => {
    if (!scanResult?.scan_id) return;

    setAnalyzingIds((prev) => new Set([...prev, vulnId]));

    try {
      const response = await analyzeVulnerabilities(scanResult.scan_id, [vulnId]);

      if (response.vulnerabilities.length > 0) {
        const analyzed = response.vulnerabilities[0];
        setVulns((prev) =>
          prev.map((v) =>
            v.id === vulnId
              ? {
                  ...v,
                  ai_analyzed: true,
                  description: analyzed.description,
                  before_code: analyzed.before_code,
                  after_code: analyzed.after_code,
                  fix_steps: analyzed.fix_steps,
                }
              : v
          )
        );
      }
    } catch (error) {
      console.error("Failed to analyze vulnerability:", error);
    } finally {
      setAnalyzingIds((prev) => {
        const newSet = new Set(prev);
        newSet.delete(vulnId);
        return newSet;
      });
    }
  };

  const handleAnalyzeAll = async () => {
    if (!scanResult?.scan_id) return;

    setIsAnalyzingAll(true);

    try {
      const unanalyzedIds = vulns
        .filter((v) => !v.ai_analyzed)
        .map((v) => v.id);

      if (unanalyzedIds.length === 0) return;

      const response = await analyzeVulnerabilities(scanResult.scan_id, unanalyzedIds);

      // Update all analyzed vulnerabilities
      const analyzedMap = new Map(
        response.vulnerabilities.map((v) => [v.id, v])
      );

      setVulns((prev) =>
        prev.map((v) => {
          const analyzed = analyzedMap.get(v.id);
          if (analyzed) {
            return {
              ...v,
              ai_analyzed: true,
              description: analyzed.description,
              before_code: analyzed.before_code,
              after_code: analyzed.after_code,
              fix_steps: analyzed.fix_steps,
            };
          }
          return v;
        })
      );
    } catch (error) {
      console.error("Failed to analyze vulnerabilities:", error);
    } finally {
      setIsAnalyzingAll(false);
    }
  };

  const getSeverityConfig = (severity: Severity | string) => {
    const severityLower = severity.toLowerCase() as Severity;
    return SEVERITY_CONFIGS[severityLower] || SEVERITY_CONFIGS.info;
  };

  const circumference = 2 * Math.PI * 80;
  const strokeDashoffset = circumference - (score / 100) * circumference;

  const gradeConfig = GRADE_CONFIGS[grade] || GRADE_CONFIGS["B"];

  // Filter vulnerabilities
  const filteredVulns = vulns.filter((v) => {
    if (severityFilter && v.severity.toLowerCase() !== severityFilter) return false;
    if (searchQuery && !v.name.toLowerCase().includes(searchQuery.toLowerCase())) return false;
    return true;
  });

  // Check if there are unanalyzed vulnerabilities
  const hasUnanalyzed = vulns.some((v) => !v.ai_analyzed);

  const severityButtons: { key: string | null; label: string }[] = [
    { key: null, label: "All" },
    { key: "critical", label: "Critical" },
    { key: "high", label: "High" },
    { key: "medium", label: "Medium" },
    { key: "low", label: "Low" },
    { key: "info", label: "Info" },
  ];

  return (
    <div className="min-h-screen">
      {/* Header */}
      <header className="flex items-center justify-between px-6 py-4 md:px-12 border-b border-border/50">
        <button
          onClick={onNewScan}
          className="flex items-center gap-3 hover:opacity-80 transition-opacity cursor-pointer"
        >
          <Shield className="w-7 h-7 text-[#00f3ff]" />
          <span className="text-lg font-semibold text-foreground">Trust</span>
        </button>
        <div className="flex items-center gap-4">
          <Button
            variant="outline"
            size="sm"
            onClick={handleShareReport}
            className="border-[#00f3ff]/30 text-[#00f3ff] hover:bg-[#00f3ff]/10"
          >
            {copiedShareLink ? (
              <Check className="w-4 h-4 mr-2" />
            ) : (
              <Share2 className="w-4 h-4 mr-2" />
            )}
            {copiedShareLink ? "Copied!" : "Share Report"}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => onNavigate("mcp")}
            className="border-[#00f3ff]/30 text-[#00f3ff] hover:bg-[#00f3ff]/10"
          >
            <Bot className="w-4 h-4 mr-2" />
            MCP Agent
            <ArrowRight className="w-4 h-4 ml-2" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={onNewScan}
            className="text-muted-foreground hover:text-foreground"
          >
            New Scan
          </Button>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-6 py-8 md:px-12">
        {/* Score Section */}
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-8 mb-10">
          {/* Score Gauge */}
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5 }}
            className="lg:col-span-1 glass rounded-2xl p-6 flex flex-col items-center justify-center"
          >
            <div className="relative w-44 h-44">
              <svg className="w-full h-full transform -rotate-90" viewBox="0 0 180 180">
                <circle
                  cx="90"
                  cy="90"
                  r="80"
                  fill="none"
                  stroke="rgba(255,255,255,0.05)"
                  strokeWidth="12"
                />
                <motion.circle
                  initial={{ strokeDashoffset: circumference }}
                  animate={{ strokeDashoffset }}
                  transition={{ duration: 1, delay: 0.3 }}
                  cx="90"
                  cy="90"
                  r="80"
                  fill="none"
                  stroke="#00f3ff"
                  strokeWidth="12"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                />
              </svg>

              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-4xl font-bold text-foreground">
                  {score}
                </span>
                <span className="text-sm text-muted-foreground">/100</span>
              </div>
            </div>

            <div className="mt-4 text-center">
              <span className={`text-2xl font-bold neon-text ${gradeConfig.textColor}`}>
                Grade: {grade}
              </span>
              <p className="text-sm text-muted-foreground mt-1">
                Security Score
              </p>
            </div>
          </motion.div>

          {/* Summary Cards */}
          <div className="lg:col-span-3 grid grid-cols-1 sm:grid-cols-3 gap-4">
            {summaryCards.map((card, index) => (
              <motion.div
                key={card.title}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: 0.2 + index * 0.1 }}
                className={`glass rounded-2xl p-6 border ${card.borderColor}`}
              >
                <div
                  className={`w-12 h-12 ${card.bgColor} rounded-xl flex items-center justify-center mb-4`}
                >
                  <card.icon className={`w-6 h-6 ${card.color}`} />
                </div>
                <p className="text-sm text-muted-foreground mb-1">
                  {card.title}
                </p>
                <p className={`text-3xl font-bold ${card.color}`}>
                  {card.count}
                </p>
              </motion.div>
            ))}
          </div>
        </div>

        {/* Vulnerability List */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.4 }}
        >
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-semibold text-foreground">
              Detected Vulnerabilities ({vulns.length})
            </h2>
            {hasUnanalyzed && (
              <Button
                onClick={handleAnalyzeAll}
                disabled={isAnalyzingAll}
                className="bg-[#00f3ff] text-background hover:bg-[#00f3ff]/90"
              >
                {isAnalyzingAll ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4 mr-2" />
                )}
                {isAnalyzingAll ? "Analyzing..." : "Get AI Insights"}
              </Button>
            )}
          </div>

          {/* Filters */}
          {vulns.length > 0 && (
            <div className="mb-4 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                {severityButtons.map((btn) => {
                  const isActive = severityFilter === btn.key;
                  const config = btn.key ? SEVERITY_CONFIGS[btn.key as Severity] : null;
                  return (
                    <button
                      key={btn.label}
                      onClick={() => setSeverityFilter(btn.key)}
                      className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
                        isActive
                          ? config
                            ? `${config.bgColor} ${config.color} border ${config.borderColor}`
                            : "bg-[#00f3ff]/20 text-[#00f3ff] border border-[#00f3ff]/30"
                          : "border border-white/10 text-muted-foreground hover:border-white/20 hover:text-foreground"
                      }`}
                    >
                      {btn.label}
                    </button>
                  );
                })}
              </div>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search vulnerabilities..."
                  className="w-full sm:w-80 glass rounded-lg pl-9 pr-4 py-2 text-sm bg-transparent border border-white/10 outline-none text-foreground placeholder:text-muted-foreground focus:border-[#00f3ff]/30 transition-colors"
                />
              </div>
              {(severityFilter || searchQuery) && (
                <p className="text-xs text-muted-foreground">
                  Showing {filteredVulns.length} of {vulns.length} vulnerabilities
                </p>
              )}
            </div>
          )}

          <div className="space-y-3">
            {filteredVulns.length === 0 ? (
              <div className="glass rounded-xl p-8 text-center">
                <Shield className="w-12 h-12 text-green-400 mx-auto mb-4" />
                <h3 className="text-lg font-semibold text-foreground mb-2">
                  {vulns.length === 0 ? "No Vulnerabilities Found" : "No Matching Vulnerabilities"}
                </h3>
                <p className="text-muted-foreground">
                  {vulns.length === 0
                    ? "Great job! Your application passed all security checks."
                    : "Try adjusting your filters or search query."}
                </p>
              </div>
            ) : (
              filteredVulns.map((vuln, index) => {
                const severityConfig = getSeverityConfig(vuln.severity);
                const isAnalyzing = analyzingIds.has(vuln.id);

                return (
                  <motion.div
                    key={vuln.id}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.4, delay: 0.5 + index * 0.05 }}
                    className={`glass rounded-xl overflow-hidden transition-all duration-300 ${
                      vuln.fixed ? "opacity-60" : ""
                    }`}
                  >
                    {/* Header */}
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedId(expandedId === vuln.id ? null : vuln.id)
                      }
                      className="w-full flex items-center justify-between p-4 text-left"
                    >
                      <div className="flex items-center gap-4">
                        <span
                          className={`px-3 py-1 rounded-full text-xs font-medium ${severityConfig.bgColor} ${severityConfig.color}`}
                        >
                          {severityConfig.label}
                        </span>
                        <span
                          className={`text-foreground font-medium ${
                            vuln.fixed ? "line-through" : ""
                          }`}
                        >
                          {vuln.name}
                        </span>
                        {vuln.fixed && (
                          <span className="flex items-center gap-1 text-green-400 text-sm">
                            <Check className="w-4 h-4" />
                            Fixed
                          </span>
                        )}
                        {vuln.ai_analyzed && !vuln.fixed && (
                          <span className="flex items-center gap-1 text-[#00f3ff] text-sm">
                            <Sparkles className="w-4 h-4" />
                            AI Analyzed
                          </span>
                        )}
                      </div>
                      {expandedId === vuln.id ? (
                        <ChevronUp className="w-5 h-5 text-muted-foreground" />
                      ) : (
                        <ChevronDown className="w-5 h-5 text-muted-foreground" />
                      )}
                    </button>

                    {/* Expanded Content */}
                    <AnimatePresence>
                      {expandedId === vuln.id && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.3 }}
                          className="overflow-hidden"
                        >
                          <div className="px-4 pb-4 space-y-4">
                            {/* Description */}
                            <div className="glass-strong rounded-xl p-4">
                              <h4 className="text-sm font-medium text-[#00f3ff] mb-2 flex items-center gap-2">
                                <Bot className="w-4 h-4" />
                                {"What's wrong?"}
                              </h4>
                              {vuln.ai_analyzed && vuln.description ? (
                                <p className="text-sm text-foreground/90 leading-relaxed">
                                  {vuln.description}
                                </p>
                              ) : (
                                <div className="text-sm text-muted-foreground">
                                  <p className="mb-2">
                                    Detected at:{" "}
                                    <code className="bg-secondary/50 px-2 py-1 rounded text-xs">
                                      {vuln.matched_at}
                                    </code>
                                  </p>
                                  {!vuln.ai_analyzed && (
                                    <Button
                                      onClick={() => handleAnalyzeVulnerability(vuln.id)}
                                      disabled={isAnalyzing}
                                      size="sm"
                                      variant="outline"
                                      className="mt-2 border-[#00f3ff]/30 text-[#00f3ff] hover:bg-[#00f3ff]/10"
                                    >
                                      {isAnalyzing ? (
                                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                      ) : (
                                        <Sparkles className="w-4 h-4 mr-2" />
                                      )}
                                      {isAnalyzing ? "Analyzing..." : "Get AI Analysis"}
                                    </Button>
                                  )}
                                </div>
                              )}
                            </div>

                            {/* Code Diff (only show if AI analyzed) */}
                            {vuln.ai_analyzed && vuln.before_code && vuln.after_code && (
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {/* Before */}
                                <div className="rounded-xl overflow-hidden">
                                  <div className="bg-red-400/10 px-4 py-2 flex items-center gap-2">
                                    <span className="text-red-400 text-sm font-medium">
                                      Before (Vulnerable)
                                    </span>
                                  </div>
                                  <pre className="bg-secondary/50 p-4 text-sm font-mono text-red-300 overflow-x-auto">
                                    <code>{vuln.before_code}</code>
                                  </pre>
                                </div>

                                {/* After */}
                                <div className="rounded-xl overflow-hidden">
                                  <div className="bg-green-400/10 px-4 py-2 flex items-center justify-between">
                                    <span className="text-green-400 text-sm font-medium">
                                      After (AI-Secured)
                                    </span>
                                    <button
                                      onClick={() => handleCopyAfterCode(vuln.id, vuln.after_code || "")}
                                      className="p-1.5 rounded-md text-green-400/60 hover:text-green-400 hover:bg-green-400/10 transition-colors"
                                      title={copiedAfterCode === vuln.id ? "Copied!" : "Copy to clipboard"}
                                    >
                                      {copiedAfterCode === vuln.id ? (
                                        <Check className="w-4 h-4" />
                                      ) : (
                                        <Copy className="w-4 h-4" />
                                      )}
                                    </button>
                                  </div>
                                  <pre className="bg-secondary/50 p-4 text-sm font-mono text-green-300 overflow-x-auto">
                                    <code>{vuln.after_code}</code>
                                  </pre>
                                </div>
                              </div>
                            )}

                            {/* Fix Steps */}
                            {vuln.ai_analyzed && vuln.fix_steps && vuln.fix_steps.length > 0 && (
                              <div className="glass-strong rounded-xl p-4">
                                <h4 className="text-sm font-medium text-green-400 mb-2">
                                  How to Fix
                                </h4>
                                <ol className="list-decimal list-inside space-y-1 text-sm text-foreground/90">
                                  {vuln.fix_steps.map((step, i) => (
                                    <li key={i}>{step}</li>
                                  ))}
                                </ol>
                              </div>
                            )}

                            {/* Actions */}
                            <div className="flex flex-wrap gap-3">
                              <Button
                                onClick={() => handleApplyFix(vuln.id)}
                                disabled={vuln.fixed}
                                className="bg-[#00f3ff] text-background hover:bg-[#00f3ff]/90 disabled:opacity-50"
                              >
                                <Check className="w-4 h-4 mr-2" />
                                {vuln.fixed ? "Fix Applied" : "Mark as Fixed"}
                              </Button>
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.div>
                );
              })
            )}
          </div>
        </motion.div>

        {/* Trust Badge Section */}
        {badge && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="mt-8"
          >
            <div className="glass rounded-2xl p-6">
              <div className="flex items-center gap-3 mb-6">
                <Award className="w-6 h-6 text-[#00f3ff]" />
                <h2 className="text-xl font-semibold text-foreground">
                  Your Trust Badge
                </h2>
              </div>

              {/* Badge Preview */}
              <div className="flex flex-col items-center justify-center glass-strong rounded-xl p-8">
                <p className="text-sm text-muted-foreground mb-4">Preview</p>
                <img
                  src={badge.badge_url}
                  alt={`Trust Score: ${grade}`}
                  className="h-8"
                />
                <a
                  href={badge.badge_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-4 text-xs text-[#00f3ff] hover:underline flex items-center gap-1"
                >
                  <ExternalLink className="w-3 h-3" />
                  Open in new tab
                </a>
              </div>
            </div>
          </motion.div>
        )}

        {/* Generate Badge Button (if no vulnerabilities or all fixed) */}
        {!badge && vulns.length === 0 && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.6 }}
            className="mt-8"
          >
            <div className="glass rounded-2xl p-6 text-center">
              <Award className="w-12 h-12 text-[#00f3ff] mx-auto mb-4" />
              <h3 className="text-lg font-semibold text-foreground mb-2">
                Celebrate Your Security!
              </h3>
              <p className="text-muted-foreground mb-4">
                Show off your perfect score with a Trust Badge on your README.
              </p>
              <Button
                onClick={handleGenerateBadge}
                disabled={isGeneratingBadge}
                className="bg-[#00f3ff] text-background hover:bg-[#00f3ff]/90"
              >
                {isGeneratingBadge ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <Award className="w-4 h-4 mr-2" />
                )}
                Generate Trust Badge
              </Button>
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
}
