"use client";

import { useState } from "react";
import { LazyMotion, domAnimation, m, AnimatePresence } from "framer-motion";
import { LandingView, saveScanToHistory } from "@/components/trust/landing-view";
import { ScanningView } from "@/components/trust/scanning-view";
import { DashboardView } from "@/components/trust/dashboard-view";
import { MCPView } from "@/components/trust/mcp-view";
import type { ScanResult, RepoScanResult } from "@/lib/types";
import { startScan, getScanStatus, startRepoScan, getRepoScanStatus } from "@/lib/api";
import { OnboardingTour } from "@/components/trust/OnboardingTour";

export type AppState = "landing" | "scanning" | "dashboard" | "mcp";

export function ClientApp() {
  const [appState, setAppState] = useState<AppState>("landing");
  const [scanTarget, setScanTarget] = useState("");
  const [scanId, setScanId] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [isRepoScan, setIsRepoScan] = useState(false);
  const [repoScanResult, setRepoScanResult] = useState<RepoScanResult | null>(null);

  const handleStartScan = async (target: string) => {
    setScanTarget(target);
    setScanError(null);
    setIsRepoScan(false);
    setRepoScanResult(null);
    setAppState("scanning");

    try {
      // Start the scan via API
      const response = await startScan(target, "quick");
      setScanId(response.scan_id);
      saveScanToHistory(response.scan_id);
    } catch (error) {
      console.error("Failed to start scan:", error);
      setScanError(error instanceof Error ? error.message : "Failed to start scan");
      // Still show scanning view - it will handle the error state
    }
  };

  const handleStartRepoScan = async (repoUrl: string, branch: string) => {
    setScanTarget(repoUrl);
    setScanError(null);
    setIsRepoScan(true);
    setScanResult(null);
    setRepoScanResult(null);
    setAppState("scanning");

    try {
      const response = await startRepoScan(repoUrl, branch);
      setScanId(response.scan_id);
      saveScanToHistory(response.scan_id);
    } catch (error) {
      console.error("Failed to start repo scan:", error);
      setScanError(error instanceof Error ? error.message : "Failed to start repo scan");
    }
  };

  const handleScanComplete = (result: ScanResult | RepoScanResult) => {
    if (isRepoScan) {
      setRepoScanResult(result as RepoScanResult);
    } else {
      setScanResult(result as ScanResult);
    }
    setAppState("dashboard");
    if (result.scan_id) {
      window.history.pushState(null, "", `/report/${result.scan_id}`);
    }
  };

  const handleScanError = (error: string) => {
    setScanError(error);
    // Stay on scanning view to show error
  };

  const handleNavigate = (state: AppState) => {
    setAppState(state);
  };

  const handleNewScan = () => {
    // Reset state for new scan
    setScanId(null);
    setScanResult(null);
    setScanError(null);
    setIsRepoScan(false);
    setRepoScanResult(null);
    setAppState("landing");
    // Reset URL back to root
    window.history.pushState(null, "", "/");
  };

  const handleViewReport = async (reportScanId: string) => {
    try {
      const result = await getScanStatus(reportScanId);
      setScanResult(result);
      setScanId(reportScanId);
      setIsRepoScan(false);
      setAppState("dashboard");
      window.history.pushState(null, "", `/report/${reportScanId}`);
    } catch (error) {
      console.error("Failed to load report:", error);
    }
  };

  const handleViewRepoReport = async (reportScanId: string) => {
    try {
      const result = await getRepoScanStatus(reportScanId);
      setRepoScanResult(result);
      setScanId(reportScanId);
      setIsRepoScan(true);
      setAppState("dashboard");
      window.history.pushState(null, "", `/report/${reportScanId}`);
    } catch (error) {
      console.error("Failed to load repo report:", error);
    }
  };

  return (
    <main className="min-h-screen bg-background overflow-hidden relative" aria-live="polite">
      <OnboardingTour />
      {/* Background grid pattern */}
      <div
        className="fixed inset-0 opacity-[0.02] pointer-events-none"
        style={{
          backgroundImage: `
            linear-gradient(rgba(0, 243, 255, 0.5) 1px, transparent 1px),
            linear-gradient(90deg, rgba(0, 243, 255, 0.5) 1px, transparent 1px)
          `,
          backgroundSize: "60px 60px",
        }}
      />

      {/* Ambient glow effects */}
      <div className="fixed top-0 left-1/4 w-[600px] h-[600px] bg-neon-cyan/5 rounded-full blur-[80px] pointer-events-none" style={{ transform: 'translateZ(0)' }} />
      <div className="fixed bottom-0 right-1/4 w-[500px] h-[500px] bg-neon-cyan/3 rounded-full blur-[60px] pointer-events-none" style={{ transform: 'translateZ(0)' }} />

      <LazyMotion features={domAnimation}>
        <AnimatePresence mode="wait">
          {appState === "landing" && (
            <m.div
              key="landing"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.4 }}
            >
              <LandingView onStartScan={handleStartScan} onStartRepoScan={handleStartRepoScan} onNavigateToMcp={() => setAppState("mcp")} onViewReport={handleViewReport} onViewRepoReport={handleViewRepoReport} />
            </m.div>
          )}

          {appState === "scanning" && (
            <m.div
              key="scanning"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 1.05 }}
              transition={{ duration: 0.4 }}
            >
              <ScanningView
                target={scanTarget}
                scanId={scanId}
                isRepoScan={isRepoScan}
                onComplete={handleScanComplete}
                onError={handleScanError}
                initialError={scanError}
                onGoHome={handleNewScan}
              />
            </m.div>
          )}

          {appState === "dashboard" && (
            <m.div
              key="dashboard"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.4 }}
            >
              <DashboardView
                scanResult={scanResult}
                isRepoScan={isRepoScan}
                repoScanResult={repoScanResult}
                onNavigate={handleNavigate}
                onNewScan={handleNewScan}
              />
            </m.div>
          )}

          {appState === "mcp" && (
            <m.div
              key="mcp"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.4 }}
            >
              <MCPView onNavigate={handleNavigate} />
            </m.div>
          )}
        </AnimatePresence>
      </LazyMotion>
    </main>
  );
}
