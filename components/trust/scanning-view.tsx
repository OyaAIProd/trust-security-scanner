"use client";

import { useEffect, useState, useCallback } from "react";
import { motion } from "framer-motion";
import { Shield, AlertCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ScanResult } from "@/lib/types";
import { getScanStatus } from "@/lib/api";

interface ScanningViewProps {
  target: string;
  scanId: string | null;
  onComplete: (result: ScanResult) => void;
  onError: (error: string) => void;
  initialError?: string | null;
}

// Simulated log messages that match the scan stages
const scanStageMessages: Record<string, { prefix: string; message: string }[]> = {
  initializing: [
    { prefix: "[Trust]", message: "Initializing security scanner..." },
    { prefix: "[Nuclei]", message: "Loading vulnerability templates..." },
  ],
  scanning: [
    { prefix: "[Nuclei]", message: "Scanning for API Key leaks..." },
    { prefix: "[Trust AI]", message: "Analyzing OAuth flow patterns..." },
    { prefix: "[Security]", message: "Checking CSRF & CORS configurations..." },
    { prefix: "[Nuclei]", message: "Detecting exposed environment variables..." },
    { prefix: "[Trust AI]", message: "Analyzing authentication endpoints..." },
    { prefix: "[Security]", message: "Scanning for SQL injection vectors..." },
    { prefix: "[Trust AI]", message: "Evaluating input sanitization..." },
    { prefix: "[Nuclei]", message: "Checking for XSS vulnerabilities..." },
    { prefix: "[Trust AI]", message: "Analyzing session management..." },
    { prefix: "[Security]", message: "Scanning dependency vulnerabilities..." },
  ],
  parsing: [
    { prefix: "[Trust]", message: "Parsing scan results..." },
  ],
  complete: [
    { prefix: "[Trust]", message: "Scan complete. Generating dashboard..." },
  ],
};

export function ScanningView({
  target,
  scanId,
  onComplete,
  onError,
  initialError,
}: ScanningViewProps) {
  const [progress, setProgress] = useState(0);
  const [currentStage, setCurrentStage] = useState("initializing");
  const [visibleLogs, setVisibleLogs] = useState<{ prefix: string; message: string }[]>([]);
  const [error, setError] = useState<string | null>(initialError || null);
  const [retrying, setRetrying] = useState(false);

  // Add log message
  const addLog = useCallback((log: { prefix: string; message: string }) => {
    setVisibleLogs((prev) => [...prev, log]);
  }, []);

  // Poll scan status
  useEffect(() => {
    if (!scanId || error) return;

    let isMounted = true;
    let pollInterval: NodeJS.Timeout;
    let logIndex = 0;

    // Add initial logs
    scanStageMessages.initializing.forEach((log, i) => {
      setTimeout(() => {
        if (isMounted) addLog(log);
      }, i * 300);
    });

    const pollStatus = async () => {
      try {
        const result = await getScanStatus(scanId);

        if (!isMounted) return;

        // Update progress
        setProgress(result.progress || 0);
        setCurrentStage(result.current_stage || "scanning");

        // Add stage-appropriate log messages
        const stageLogs = scanStageMessages[result.current_stage || "scanning"] || [];
        if (logIndex < stageLogs.length) {
          addLog(stageLogs[logIndex]);
          logIndex++;
        }

        // Check completion
        if (result.status === "completed") {
          setProgress(100);
          setCurrentStage("complete");
          scanStageMessages.complete.forEach((log) => addLog(log));

          setTimeout(() => {
            if (isMounted) onComplete(result);
          }, 1000);

          return; // Stop polling
        }

        if (result.status === "failed") {
          setError(result.error_message || "Scan failed");
          onError(result.error_message || "Scan failed");
          return; // Stop polling
        }

        // Continue polling
        pollInterval = setTimeout(pollStatus, 2000);
      } catch (err) {
        if (isMounted) {
          const errorMessage = err instanceof Error ? err.message : "Connection error";
          setError(errorMessage);
          onError(errorMessage);
        }
      }
    };

    // Start polling after a short delay
    const startDelay = setTimeout(() => {
      pollStatus();
    }, 1000);

    return () => {
      isMounted = false;
      clearTimeout(startDelay);
      clearTimeout(pollInterval);
    };
  }, [scanId, error, onComplete, onError, addLog]);

  // Simulated progress for when scanId is not available yet
  useEffect(() => {
    if (scanId || error) return;

    // Show initial loading animation while waiting for scanId
    const interval = setInterval(() => {
      setProgress((prev) => Math.min(prev + 1, 10));
    }, 100);

    return () => clearInterval(interval);
  }, [scanId, error]);

  const handleRetry = () => {
    setRetrying(true);
    setError(null);
    setProgress(0);
    setVisibleLogs([]);
    // Parent component will handle retry via onError callback
    window.location.reload();
  };

  const circumference = 2 * Math.PI * 120;
  const strokeDashoffset = circumference - (progress / 100) * circumference;

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-6 py-12">
      <div className="w-full max-w-4xl mx-auto">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center mb-12"
        >
          <div className="flex items-center justify-center gap-3 mb-4">
            <Shield className="w-8 h-8 text-[#00f3ff]" />
            <span className="text-xl font-semibold text-foreground">Trust</span>
          </div>
          <p className="text-muted-foreground">
            Scanning:{" "}
            <span className="text-[#00f3ff] font-mono">{target}</span>
          </p>
        </motion.div>

        {/* Error State */}
        {error && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="mb-8 p-6 glass rounded-2xl border border-red-400/30"
          >
            <div className="flex items-center gap-3 text-red-400 mb-4">
              <AlertCircle className="w-6 h-6" />
              <span className="font-semibold">Scan Error</span>
            </div>
            <p className="text-muted-foreground mb-4">{error}</p>
            <Button
              onClick={handleRetry}
              disabled={retrying}
              className="bg-[#00f3ff] text-background hover:bg-[#00f3ff]/90"
            >
              <RefreshCw className={`w-4 h-4 mr-2 ${retrying ? "animate-spin" : ""}`} />
              {retrying ? "Retrying..." : "Try Again"}
            </Button>
          </motion.div>
        )}

        {/* Progress Ring */}
        {!error && (
          <div className="flex flex-col lg:flex-row items-center justify-center gap-12 mb-12">
            <motion.div
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.5 }}
              className="relative w-64 h-64"
            >
              {/* Glow effect */}
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="w-48 h-48 bg-[#00f3ff]/20 rounded-full blur-3xl" />
              </div>

              {/* SVG Ring */}
              <svg
                className="w-full h-full transform -rotate-90"
                viewBox="0 0 256 256"
              >
                {/* Background ring */}
                <circle
                  cx="128"
                  cy="128"
                  r="120"
                  fill="none"
                  stroke="rgba(255,255,255,0.05)"
                  strokeWidth="8"
                />
                {/* Progress ring */}
                <motion.circle
                  cx="128"
                  cy="128"
                  r="120"
                  fill="none"
                  stroke="#00f3ff"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  className="drop-shadow-[0_0_10px_rgba(0,243,255,0.5)]"
                />
              </svg>

              {/* Center content */}
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <motion.span
                  key={progress}
                  initial={{ scale: 1.1 }}
                  animate={{ scale: 1 }}
                  className="text-5xl font-bold text-[#00f3ff] neon-text font-mono"
                >
                  {progress}%
                </motion.span>
                <span className="text-sm text-muted-foreground mt-2 capitalize">
                  {currentStage === "complete" ? "Complete" : "Analyzing"}
                </span>
              </div>
            </motion.div>

            {/* Terminal Logs */}
            <motion.div
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.5, delay: 0.2 }}
              className="flex-1 w-full max-w-lg glass rounded-2xl p-6 h-64 overflow-hidden"
            >
              <div className="flex items-center gap-2 mb-4">
                <div className="w-3 h-3 rounded-full bg-red-500/50" />
                <div className="w-3 h-3 rounded-full bg-yellow-500/50" />
                <div className="w-3 h-3 rounded-full bg-green-500/50" />
                <span className="text-xs text-muted-foreground ml-2 font-mono">
                  trust-scanner.log
                </span>
              </div>

              <div className="font-mono text-sm space-y-2 overflow-y-auto h-48 pr-2">
                {visibleLogs.map((log, index) => (
                  <motion.div
                    key={`log-${index}`}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.3 }}
                    className="flex gap-2"
                  >
                    <span
                      className={`shrink-0 ${
                        log.prefix === "[Trust AI]"
                          ? "text-[#00f3ff]"
                          : log.prefix === "[Nuclei]"
                            ? "text-green-400"
                            : log.prefix === "[Security]"
                              ? "text-yellow-400"
                              : "text-purple-400"
                      }`}
                    >
                      {log.prefix}
                    </span>
                    <span className="text-muted-foreground">{log.message}</span>
                  </motion.div>
                ))}
                {/* Blinking cursor */}
                <motion.span
                  animate={{ opacity: [1, 0, 1] }}
                  transition={{ duration: 1, repeat: Number.POSITIVE_INFINITY }}
                  className="inline-block w-2 h-4 bg-[#00f3ff]"
                />
              </div>
            </motion.div>
          </div>
        )}

        {/* Scanning indicators */}
        {!error && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.5 }}
            className="flex flex-wrap justify-center gap-4"
          >
            {[
              "API Security",
              "Authentication",
              "Data Protection",
              "Dependencies",
            ].map((item, index) => (
              <motion.div
                key={item}
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.6 + index * 0.1 }}
                className="flex items-center gap-2 px-4 py-2 glass rounded-full"
              >
                <motion.div
                  animate={{
                    opacity: progress > (index + 1) * 25 ? 1 : [0.3, 1, 0.3],
                  }}
                  transition={
                    progress > (index + 1) * 25
                      ? {}
                      : { duration: 1.5, repeat: Number.POSITIVE_INFINITY }
                  }
                  className={`w-2 h-2 rounded-full ${
                    progress > (index + 1) * 25
                      ? "bg-green-400"
                      : "bg-[#00f3ff]"
                  }`}
                />
                <span className="text-sm text-muted-foreground">{item}</span>
              </motion.div>
            ))}
          </motion.div>
        )}
      </div>
    </div>
  );
}
