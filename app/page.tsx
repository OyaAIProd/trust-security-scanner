"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { LandingView, saveScanToHistory } from "@/components/trust/landing-view";
import { ScanningView } from "@/components/trust/scanning-view";
import { DashboardView } from "@/components/trust/dashboard-view";
import { MCPView } from "@/components/trust/mcp-view";
import type { ScanResult } from "@/lib/types";
import { startScan, getScanStatus } from "@/lib/api";

export type AppState = "landing" | "scanning" | "dashboard" | "mcp";

export default function TrustApp() {
  const [appState, setAppState] = useState<AppState>("landing");
  const [scanTarget, setScanTarget] = useState("");
  const [scanId, setScanId] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);

  const handleStartScan = async (target: string) => {
    setScanTarget(target);
    setScanError(null);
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

  const handleScanComplete = (result: ScanResult) => {
    setScanResult(result);
    setAppState("dashboard");
    // Update URL to shareable report path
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
    setAppState("landing");
    // Reset URL back to root
    window.history.pushState(null, "", "/");
  };

  const handleViewReport = async (reportScanId: string) => {
    try {
      const result = await getScanStatus(reportScanId);
      setScanResult(result);
      setScanId(reportScanId);
      setAppState("dashboard");
      window.history.pushState(null, "", `/report/${reportScanId}`);
    } catch (error) {
      console.error("Failed to load report:", error);
    }
  };

  return (
    <main className="min-h-screen bg-background overflow-hidden relative">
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
      <div className="fixed top-0 left-1/4 w-[600px] h-[600px] bg-[#00f3ff]/5 rounded-full blur-[150px] pointer-events-none" />
      <div className="fixed bottom-0 right-1/4 w-[500px] h-[500px] bg-[#00f3ff]/3 rounded-full blur-[120px] pointer-events-none" />

      <AnimatePresence mode="wait">
        {appState === "landing" && (
          <motion.div
            key="landing"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.4 }}
          >
            <LandingView onStartScan={handleStartScan} onNavigateToMcp={() => setAppState("mcp")} onViewReport={handleViewReport} />
          </motion.div>
        )}

        {appState === "scanning" && (
          <motion.div
            key="scanning"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.05 }}
            transition={{ duration: 0.4 }}
          >
            <ScanningView
              target={scanTarget}
              scanId={scanId}
              onComplete={handleScanComplete}
              onError={handleScanError}
              initialError={scanError}
              onGoHome={handleNewScan}
            />
          </motion.div>
        )}

        {appState === "dashboard" && (
          <motion.div
            key="dashboard"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.4 }}
          >
            <DashboardView
              scanResult={scanResult}
              onNavigate={handleNavigate}
              onNewScan={handleNewScan}
            />
          </motion.div>
        )}

        {appState === "mcp" && (
          <motion.div
            key="mcp"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.4 }}
          >
            <MCPView onNavigate={handleNavigate} />
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}
