"use client";

import { useState, useEffect } from "react";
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
  BarChart3,
  Download,
  FileText,
  FileSpreadsheet,
  Clock,
  Bell,
  Trash2,
  Plus,
  X,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
  ResponsiveContainer,
} from "recharts";
import { Button } from "@/components/ui/button";
import type { AppState } from "@/components/trust/client-app";
import type {
  ScanResult,
  NucleiVulnerability,
  VulnerabilityWithAnalysis,
  Severity,
  BenchmarkData,
  ScheduledScan,
  RepoScanResult,
  RepoVulnerability,
  RepoVulnType,
} from "@/lib/types";
import { SEVERITY_CONFIGS, GRADE_CONFIGS, VULN_TYPE_CONFIGS } from "@/lib/types";
import {
  analyzeVulnerabilities,
  generateBadge,
  markAsFixed,
  markRepoVulnAsFixed,
  getBenchmark,
  exportReport,
  createScheduledScan,
  getScheduledScans,
  deleteScheduledScan,
  type BadgeResponse,
} from "@/lib/api";

interface DashboardViewProps {
  scanResult: ScanResult | null;
  isRepoScan?: boolean;
  repoScanResult?: RepoScanResult | null;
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

export function DashboardView({ scanResult, isRepoScan, repoScanResult, onNavigate, onNewScan }: DashboardViewProps) {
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
  const [benchmark, setBenchmark] = useState<BenchmarkData | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportingFormat, setExportingFormat] = useState<"pdf" | "csv" | null>(null);
  const [schedules, setSchedules] = useState<ScheduledScan[]>([]);
  const [showScheduleForm, setShowScheduleForm] = useState(false);
  const [scheduleFreq, setScheduleFreq] = useState<"hourly" | "daily" | "weekly">("daily");
  const [scheduleEmail, setScheduleEmail] = useState("");
  const [scheduleSlack, setScheduleSlack] = useState("");
  const [isCreatingSchedule, setIsCreatingSchedule] = useState(false);
  const [deletingScheduleId, setDeletingScheduleId] = useState<string | null>(null);

  // Repo scan vulnerability state
  const [repoVulns, setRepoVulns] = useState<(RepoVulnerability & { fixed?: boolean })[]>(
    repoScanResult?.vulnerabilities?.map((v) => ({ ...v, fixed: v.is_fixed || false })) || []
  );
  const [repoVulnTypeFilter, setRepoVulnTypeFilter] = useState<RepoVulnType | null>(null);

  // Use repo scan data when in repo mode
  const score = isRepoScan ? (repoScanResult?.score ?? 68) : (scanResult?.score ?? 68);
  const grade = isRepoScan ? (repoScanResult?.grade ?? "B-") : (scanResult?.grade ?? "B-");
  const summary = isRepoScan ? repoScanResult?.summary : scanResult?.summary;

  // Fetch benchmark data
  useEffect(() => {
    getBenchmark(score)
      .then(setBenchmark)
      .catch((err) => console.error("Failed to fetch benchmark:", err));
  }, [score]);

  // Fetch scheduled scans
  useEffect(() => {
    getScheduledScans()
      .then((res) => setSchedules(res.schedules))
      .catch((err) => console.error("Failed to fetch schedules:", err));
  }, []);

  const cronMap = {
    hourly: "0 * * * *",
    daily: "0 9 * * *",
    weekly: "0 9 * * 1",
  } as const;

  const cronLabel = (cron: string) => {
    if (cron === "0 * * * *") return "Hourly";
    if (cron === "0 9 * * *") return "Daily at 9:00 AM";
    if (cron === "0 9 * * 1") return "Weekly on Monday";
    return cron;
  };

  const handleCreateSchedule = async () => {
    if (!scanResult?.target_url) return;
    setIsCreatingSchedule(true);
    try {
      const newSchedule = await createScheduledScan({
        target_url: scanResult.target_url,
        cron_expression: cronMap[scheduleFreq],
        notification_email: scheduleEmail || undefined,
        slack_webhook_url: scheduleSlack || undefined,
      });
      setSchedules((prev) => [...prev, newSchedule]);
      setShowScheduleForm(false);
      setScheduleEmail("");
      setScheduleSlack("");
    } catch (error) {
      console.error("Failed to create schedule:", error);
    } finally {
      setIsCreatingSchedule(false);
    }
  };

  const handleDeleteSchedule = async (id: string) => {
    setDeletingScheduleId(id);
    try {
      await deleteScheduledScan(id);
      setSchedules((prev) => prev.filter((s) => s.id !== id));
    } catch (error) {
      console.error("Failed to delete schedule:", error);
    } finally {
      setDeletingScheduleId(null);
    }
  };

  // Calculate summary cards from actual data
  const summaryCards = isRepoScan
    ? [
        {
          icon: AlertTriangle,
          title: "Secrets Found",
          count: (summary as RepoScanResult["summary"])?.secrets || 0,
          color: "text-red-400",
          bgColor: "bg-red-400/10",
          borderColor: "border-red-400/20",
        },
        {
          icon: Key,
          title: "Code Issues (SAST)",
          count: (summary as RepoScanResult["summary"])?.sast || 0,
          color: "text-yellow-400",
          bgColor: "bg-yellow-400/10",
          borderColor: "border-yellow-400/20",
        },
        {
          icon: Eye,
          title: "Dependency CVEs (SCA)",
          count: (summary as RepoScanResult["summary"])?.sca || 0,
          color: "text-blue-400",
          bgColor: "bg-blue-400/10",
          borderColor: "border-blue-400/20",
        },
      ]
    : [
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
    if (isRepoScan) {
      // Repo vulnerability fix
      setRepoVulns((prev) =>
        prev.map((v) => (v.id === id ? { ...v, fixed: true } : v))
      );
      try {
        await markRepoVulnAsFixed(id);
      } catch (error) {
        console.error("Failed to mark as fixed:", error);
        setRepoVulns((prev) =>
          prev.map((v) => (v.id === id ? { ...v, fixed: false } : v))
        );
      }
      return;
    }

    // URL scan vulnerability fix (original)
    setVulns((prev) =>
      prev.map((v) => (v.id === id ? { ...v, fixed: true } : v))
    );

    try {
      await markAsFixed(id);
    } catch (error) {
      console.error("Failed to mark as fixed:", error);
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

  const getShareUrl = () => {
    const currentScanId = isRepoScan ? repoScanResult?.scan_id : scanResult?.scan_id;
    if (!currentScanId) return "";
    return `${window.location.origin}/report/${currentScanId}`;
  };

  const handleShareReport = async () => {
    const url = getShareUrl();
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedShareLink(true);
      setTimeout(() => setCopiedShareLink(false), 2000);
    } catch (error) {
      console.error("Failed to copy share link:", error);
    }
  };

  const handleShareTwitter = () => {
    const url = getShareUrl();
    if (!url) return;
    const currentScore = isRepoScan ? repoScanResult?.score : scanResult?.score;
    const currentGrade = isRepoScan ? repoScanResult?.grade : scanResult?.grade;
    const text = `My website security score is ${currentScore ?? "?"}/100 (Grade ${currentGrade ?? "?"})! Scan your site for free with Trust Security`;
    window.open(
      `https://x.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`,
      "_blank",
      "noopener,noreferrer,width=550,height=420"
    );
  };

  const handleShareLinkedIn = () => {
    const url = getShareUrl();
    if (!url) return;
    window.open(
      `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`,
      "_blank",
      "noopener,noreferrer,width=550,height=420"
    );
  };

  const handleExport = async (format: "pdf" | "csv") => {
    const currentScanId = isRepoScan ? repoScanResult?.scan_id : scanResult?.scan_id;
    if (!currentScanId) return;
    setExportingFormat(format);
    setExportOpen(false);
    try {
      await exportReport(currentScanId, format);
    } catch (error) {
      console.error(`Failed to export ${format}:`, error);
    } finally {
      setExportingFormat(null);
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

  // Filter repo vulnerabilities
  const filteredRepoVulns = repoVulns.filter((v) => {
    if (severityFilter && v.severity.toLowerCase() !== severityFilter) return false;
    if (repoVulnTypeFilter && v.vuln_type !== repoVulnTypeFilter) return false;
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
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleShareTwitter}
            className="border-[#00f3ff]/30 text-[#00f3ff] hover:bg-[#00f3ff]/10 px-3"
            title="Share on X (Twitter)"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleShareLinkedIn}
            className="border-[#00f3ff]/30 text-[#00f3ff] hover:bg-[#00f3ff]/10 px-3"
            title="Share on LinkedIn"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor"><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 01-2.063-2.065 2.064 2.064 0 112.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/></svg>
          </Button>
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
            {copiedShareLink ? "Copied!" : "Copy Link"}
          </Button>
          {/* Export Dropdown */}
          <div className="relative">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setExportOpen(!exportOpen)}
              disabled={exportingFormat !== null}
              className="border-[#00f3ff]/30 text-[#00f3ff] hover:bg-[#00f3ff]/10"
            >
              {exportingFormat ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Download className="w-4 h-4 mr-2" />
              )}
              {exportingFormat ? "Exporting..." : "Export"}
              <ChevronDown className="w-3 h-3 ml-1" />
            </Button>
            {exportOpen && (
              <div className="absolute right-0 top-full mt-1 z-50 glass rounded-lg border border-[#00f3ff]/20 py-1 min-w-[140px] shadow-lg">
                <button
                  onClick={() => handleExport("pdf")}
                  className="w-full flex items-center gap-2 px-3 py-2 text-sm text-foreground hover:bg-[#00f3ff]/10 transition-colors"
                >
                  <FileText className="w-4 h-4 text-red-400" />
                  Export as PDF
                </button>
                <button
                  onClick={() => handleExport("csv")}
                  className="w-full flex items-center gap-2 px-3 py-2 text-sm text-foreground hover:bg-[#00f3ff]/10 transition-colors"
                >
                  <FileSpreadsheet className="w-4 h-4 text-green-400" />
                  Export as CSV
                </button>
              </div>
            )}
          </div>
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
        {/* Repo Scan Info Banner */}
        {isRepoScan && repoScanResult && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="glass rounded-xl p-4 mb-6 flex items-center gap-4"
          >
            <div className="w-10 h-10 bg-[#00f3ff]/10 rounded-lg flex items-center justify-center shrink-0">
              <ExternalLink className="w-5 h-5 text-[#00f3ff]" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-foreground truncate">
                {repoScanResult.repo_name}
              </p>
              <p className="text-xs text-muted-foreground">
                Branch: <span className="text-[#00f3ff]">{repoScanResult.branch}</span>
                {repoScanResult.commit_hash && (
                  <> &middot; Commit: <code className="text-xs">{repoScanResult.commit_hash.slice(0, 7)}</code></>
                )}
                {repoScanResult.files_scanned > 0 && (
                  <> &middot; {repoScanResult.files_scanned.toLocaleString()} files scanned</>
                )}
              </p>
            </div>
            <a
              href={repoScanResult.repo_url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-[#00f3ff] hover:underline flex items-center gap-1 shrink-0"
            >
              View on GitHub
              <ExternalLink className="w-3 h-3" />
            </a>
          </motion.div>
        )}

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

        {/* Benchmark Section */}
        {benchmark && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.35 }}
            className="glass rounded-2xl p-6 mb-10"
          >
            <div className="flex items-center gap-3 mb-4">
              <BarChart3 className="w-5 h-5 text-[#00f3ff]" />
              <h2 className="text-lg font-semibold text-foreground">
                Benchmark Comparison
              </h2>
            </div>

            <p className="text-sm text-muted-foreground mb-1">
              Based on <span className="text-foreground font-medium">{benchmark.total_scans.toLocaleString()}</span> scans
              {" | "}Average: <span className="text-foreground font-medium">{benchmark.avg_score}</span>
              {" | "}Median: <span className="text-foreground font-medium">{benchmark.median_score}</span>
            </p>
            <p className="text-lg font-semibold neon-text text-[#00f3ff] mb-4">
              You&apos;re in the top {benchmark.percentile}% of scanned sites
            </p>

            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={benchmark.score_distribution} barCategoryGap="15%">
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                  <XAxis
                    dataKey="range"
                    tick={{ fill: "rgba(255,255,255,0.5)", fontSize: 12 }}
                    axisLine={{ stroke: "rgba(255,255,255,0.1)" }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: "rgba(255,255,255,0.5)", fontSize: 12 }}
                    axisLine={{ stroke: "rgba(255,255,255,0.1)" }}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "rgba(10,10,15,0.95)",
                      border: "1px solid rgba(0,243,255,0.3)",
                      borderRadius: "8px",
                      color: "#fff",
                      fontSize: "13px",
                    }}
                    formatter={(value: number) => [`${value} scans`, "Count"]}
                  />
                  <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                    {benchmark.score_distribution.map((entry, index) => {
                      // Highlight the bar that contains the current score
                      const rangeParts = entry.range.replace(/[^\d-]/g, "").split("-");
                      const lo = parseInt(rangeParts[0], 10);
                      const hi = parseInt(rangeParts[1], 10);
                      const isCurrentRange = score >= lo && score <= hi;
                      return (
                        <Cell
                          key={`cell-${index}`}
                          fill={isCurrentRange ? "#00f3ff" : "rgba(0,243,255,0.25)"}
                          stroke={isCurrentRange ? "#00f3ff" : "transparent"}
                          strokeWidth={isCurrentRange ? 2 : 0}
                        />
                      );
                    })}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </motion.div>
        )}

        {/* Vulnerability List */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.4 }}
        >
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-semibold text-foreground">
              {isRepoScan
                ? `Detected Vulnerabilities (${repoVulns.length})`
                : `Detected Vulnerabilities (${vulns.length})`}
            </h2>
            {!isRepoScan && hasUnanalyzed && (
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

          {/* Filters & Vulnerability List */}
          {isRepoScan ? (
            /* ========== REPO SCAN VULNERABILITIES ========== */
            <>
              {repoVulns.length > 0 && (
                <div className="mb-4 space-y-3">
                  {/* Type filter */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => { setRepoVulnTypeFilter(null); setSeverityFilter(null); }}
                      className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
                        !repoVulnTypeFilter && !severityFilter
                          ? "bg-[#00f3ff]/20 text-[#00f3ff] border border-[#00f3ff]/30"
                          : "border border-white/10 text-muted-foreground hover:border-white/20 hover:text-foreground"
                      }`}
                    >
                      All
                    </button>
                    {(["secret", "sast", "sca"] as RepoVulnType[]).map((type) => {
                      const tc = VULN_TYPE_CONFIGS[type];
                      const isActive = repoVulnTypeFilter === type;
                      return (
                        <button
                          key={type}
                          onClick={() => { setRepoVulnTypeFilter(isActive ? null : type); setSeverityFilter(null); }}
                          className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
                            isActive
                              ? `${tc.bgColor} ${tc.color} border border-white/20`
                              : "border border-white/10 text-muted-foreground hover:border-white/20 hover:text-foreground"
                          }`}
                        >
                          {tc.label}
                        </button>
                      );
                    })}
                    <span className="text-xs text-muted-foreground/50 mx-1">|</span>
                    {severityButtons.map((btn) => {
                      if (btn.key === null) return null;
                      const isActive = severityFilter === btn.key;
                      const config = SEVERITY_CONFIGS[btn.key as Severity];
                      return (
                        <button
                          key={btn.label}
                          onClick={() => setSeverityFilter(isActive ? null : btn.key)}
                          className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
                            isActive
                              ? `${config.bgColor} ${config.color} border ${config.borderColor}`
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
                  {(severityFilter || searchQuery || repoVulnTypeFilter) && (
                    <p className="text-xs text-muted-foreground">
                      Showing {filteredRepoVulns.length} of {repoVulns.length} vulnerabilities
                    </p>
                  )}
                </div>
              )}

              <div className="space-y-3">
                {filteredRepoVulns.length === 0 ? (
                  <div className="glass rounded-xl p-8 text-center">
                    <Shield className="w-12 h-12 text-green-400 mx-auto mb-4" />
                    <h3 className="text-lg font-semibold text-foreground mb-2">
                      {repoVulns.length === 0 ? "No Vulnerabilities Found" : "No Matching Vulnerabilities"}
                    </h3>
                    <p className="text-muted-foreground">
                      {repoVulns.length === 0
                        ? "Great job! Your repository passed all security checks."
                        : "Try adjusting your filters or search query."}
                    </p>
                  </div>
                ) : (
                  filteredRepoVulns.map((vuln, index) => {
                    const severityConfig = getSeverityConfig(vuln.severity);
                    const typeConfig = VULN_TYPE_CONFIGS[vuln.vuln_type];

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
                          <div className="flex items-center gap-3 flex-wrap">
                            <span
                              className={`px-3 py-1 rounded-full text-xs font-medium ${severityConfig.bgColor} ${severityConfig.color}`}
                            >
                              {severityConfig.label}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded text-xs font-medium ${typeConfig.bgColor} ${typeConfig.color}`}
                            >
                              {typeConfig.label}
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
                          </div>
                          {expandedId === vuln.id ? (
                            <ChevronUp className="w-5 h-5 text-muted-foreground shrink-0" />
                          ) : (
                            <ChevronDown className="w-5 h-5 text-muted-foreground shrink-0" />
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
                                {/* File Location */}
                                {vuln.file_path && (
                                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                                    <FileText className="w-4 h-4 shrink-0" />
                                    <code className="bg-secondary/50 px-2 py-1 rounded text-xs">
                                      {vuln.file_path}
                                      {vuln.line_number && `:${vuln.line_number}`}
                                    </code>
                                  </div>
                                )}

                                {/* Description */}
                                {vuln.description && (
                                  <div className="glass-strong rounded-xl p-4">
                                    <h4 className="text-sm font-medium text-[#00f3ff] mb-2 flex items-center gap-2">
                                      <Bot className="w-4 h-4" />
                                      {"What's wrong?"}
                                    </h4>
                                    <p className="text-sm text-foreground/90 leading-relaxed">
                                      {vuln.description}
                                    </p>
                                  </div>
                                )}

                                {/* Code Snippet */}
                                {vuln.code_snippet && (
                                  <div className="rounded-xl overflow-hidden">
                                    <div className="bg-red-400/10 px-4 py-2">
                                      <span className="text-red-400 text-sm font-medium">
                                        Detected Code
                                      </span>
                                    </div>
                                    <pre className="bg-secondary/50 p-4 text-sm font-mono text-red-300 overflow-x-auto whitespace-pre-wrap">
                                      <code>{vuln.code_snippet}</code>
                                    </pre>
                                  </div>
                                )}

                                {/* SCA Package Info */}
                                {vuln.vuln_type === "sca" && vuln.package_name && (
                                  <div className="glass-strong rounded-xl p-4">
                                    <h4 className="text-sm font-medium text-blue-400 mb-2">
                                      Package Info
                                    </h4>
                                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm">
                                      <div>
                                        <span className="text-muted-foreground">Package:</span>{" "}
                                        <span className="text-foreground font-medium">{vuln.package_name}</span>
                                      </div>
                                      {vuln.installed_version && (
                                        <div>
                                          <span className="text-muted-foreground">Installed:</span>{" "}
                                          <span className="text-red-400 font-mono">{vuln.installed_version}</span>
                                        </div>
                                      )}
                                      {vuln.fixed_version && (
                                        <div>
                                          <span className="text-muted-foreground">Fixed in:</span>{" "}
                                          <span className="text-green-400 font-mono">{vuln.fixed_version}</span>
                                        </div>
                                      )}
                                      {vuln.cve_id && (
                                        <div>
                                          <span className="text-muted-foreground">CVE:</span>{" "}
                                          <a
                                            href={`https://nvd.nist.gov/vuln/detail/${vuln.cve_id}`}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="text-[#00f3ff] hover:underline"
                                          >
                                            {vuln.cve_id}
                                          </a>
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                )}

                                {/* Fix Suggestion */}
                                {vuln.fix_suggestion && (
                                  <div className="glass-strong rounded-xl p-4">
                                    <h4 className="text-sm font-medium text-green-400 mb-2">
                                      How to Fix
                                    </h4>
                                    <p className="text-sm text-foreground/90">
                                      {vuln.fix_suggestion}
                                    </p>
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
            </>
          ) : (
            /* ========== URL SCAN VULNERABILITIES (original) ========== */
            <>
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
            </>
          )}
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

        {/* Scheduled Recurring Scan Section (URL scans only) */}
        {!isRepoScan && <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.7 }}
          className="mt-8"
        >
          <div className="glass rounded-2xl p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <Clock className="w-5 h-5 text-[#00f3ff]" />
                <h2 className="text-lg font-semibold text-foreground">
                  Schedule Recurring Scan
                </h2>
              </div>
              {!showScheduleForm && (
                <Button
                  onClick={() => setShowScheduleForm(true)}
                  size="sm"
                  className="bg-[#00f3ff] text-background hover:bg-[#00f3ff]/90"
                >
                  <Plus className="w-4 h-4 mr-2" />
                  New Schedule
                </Button>
              )}
            </div>

            {/* Schedule Form */}
            <AnimatePresence>
              {showScheduleForm && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.3 }}
                  className="overflow-hidden"
                >
                  <div className="glass-strong rounded-xl p-4 mb-4 space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-medium text-foreground">
                        Schedule for{" "}
                        <span className="text-[#00f3ff]">{scanResult?.target_url}</span>
                      </h3>
                      <button
                        onClick={() => setShowScheduleForm(false)}
                        className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-white/10 transition-colors"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Frequency */}
                    <div>
                      <label className="text-xs text-muted-foreground mb-2 block">Frequency</label>
                      <div className="flex gap-2">
                        {(["hourly", "daily", "weekly"] as const).map((freq) => (
                          <button
                            key={freq}
                            onClick={() => setScheduleFreq(freq)}
                            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                              scheduleFreq === freq
                                ? "bg-[#00f3ff]/10 text-[#00f3ff] border border-[#00f3ff]/30"
                                : "bg-secondary/50 text-muted-foreground hover:text-foreground border border-transparent"
                            }`}
                          >
                            {freq.charAt(0).toUpperCase() + freq.slice(1)}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Notification Email */}
                    <div>
                      <label className="text-xs text-muted-foreground mb-2 flex items-center gap-1.5">
                        <Bell className="w-3.5 h-3.5" />
                        Email notification (optional)
                      </label>
                      <input
                        type="email"
                        value={scheduleEmail}
                        onChange={(e) => setScheduleEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full sm:w-80 glass rounded-lg px-3 py-2 text-sm bg-transparent border border-white/10 outline-none text-foreground placeholder:text-muted-foreground focus:border-[#00f3ff]/30 transition-colors"
                      />
                    </div>

                    {/* Slack Webhook */}
                    <div>
                      <label className="text-xs text-muted-foreground mb-2 flex items-center gap-1.5">
                        <Bell className="w-3.5 h-3.5" />
                        Slack webhook URL (optional)
                      </label>
                      <input
                        type="url"
                        value={scheduleSlack}
                        onChange={(e) => setScheduleSlack(e.target.value)}
                        placeholder="https://hooks.slack.com/services/..."
                        className="w-full glass rounded-lg px-3 py-2 text-sm bg-transparent border border-white/10 outline-none text-foreground placeholder:text-muted-foreground focus:border-[#00f3ff]/30 transition-colors"
                      />
                    </div>

                    <Button
                      onClick={handleCreateSchedule}
                      disabled={isCreatingSchedule}
                      className="bg-[#00f3ff] text-background hover:bg-[#00f3ff]/90"
                    >
                      {isCreatingSchedule ? (
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      ) : (
                        <Clock className="w-4 h-4 mr-2" />
                      )}
                      {isCreatingSchedule ? "Creating..." : "Create Schedule"}
                    </Button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Existing Schedules List */}
            {schedules.length > 0 ? (
              <div className="space-y-2">
                {schedules.map((sched) => (
                  <div
                    key={sched.id}
                    className="flex items-center justify-between glass-strong rounded-xl px-4 py-3"
                  >
                    <div className="flex items-center gap-4">
                      <div className={`w-2 h-2 rounded-full ${sched.enabled ? "bg-green-400" : "bg-gray-500"}`} />
                      <div>
                        <p className="text-sm text-foreground font-medium">
                          {sched.target_url}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {cronLabel(sched.cron_expression)}
                          {sched.next_run_at && (
                            <> &middot; Next: {new Date(sched.next_run_at).toLocaleString()}</>
                          )}
                          {sched.notification_email && (
                            <> &middot; <Bell className="w-3 h-3 inline" /> {sched.notification_email}</>
                          )}
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={() => handleDeleteSchedule(sched.id)}
                      disabled={deletingScheduleId === sched.id}
                      className="p-2 rounded-lg text-muted-foreground hover:text-red-400 hover:bg-red-400/10 transition-colors disabled:opacity-50"
                      title="Delete schedule"
                    >
                      {deletingScheduleId === sched.id ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Trash2 className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              !showScheduleForm && (
                <p className="text-sm text-muted-foreground text-center py-4">
                  No scheduled scans yet. Create one to monitor your site continuously.
                </p>
              )
            )}
          </div>
        </motion.div>}
      </div>
    </div>
  );
}
