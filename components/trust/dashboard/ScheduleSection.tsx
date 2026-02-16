"use client";

import { motion, AnimatePresence } from "framer-motion";
import {
  Clock,
  Bell,
  Loader2,
  Trash2,
  Plus,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ScheduledScan } from "@/lib/types";

interface ScheduleSectionProps {
  targetUrl?: string;
  schedules: ScheduledScan[];
  showScheduleForm: boolean;
  setShowScheduleForm: (show: boolean) => void;
  scheduleFreq: "hourly" | "daily" | "weekly";
  setScheduleFreq: (freq: "hourly" | "daily" | "weekly") => void;
  scheduleEmail: string;
  setScheduleEmail: (email: string) => void;
  scheduleSlack: string;
  setScheduleSlack: (slack: string) => void;
  isCreatingSchedule: boolean;
  onCreateSchedule: () => void;
  deletingScheduleId: string | null;
  onDeleteSchedule: (id: string) => void;
}

const cronLabel = (cron: string) => {
  if (cron === "0 * * * *") return "Hourly";
  if (cron === "0 9 * * *") return "Daily at 9:00 AM";
  if (cron === "0 9 * * 1") return "Weekly on Monday";
  return cron;
};

export function ScheduleSection({
  targetUrl,
  schedules,
  showScheduleForm,
  setShowScheduleForm,
  scheduleFreq,
  setScheduleFreq,
  scheduleEmail,
  setScheduleEmail,
  scheduleSlack,
  setScheduleSlack,
  isCreatingSchedule,
  onCreateSchedule,
  deletingScheduleId,
  onDeleteSchedule,
}: ScheduleSectionProps) {
  return (
    <motion.div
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
              aria-label="Create new scheduled scan"
              className="bg-[#00f3ff] text-background hover:bg-[#00f3ff]/90"
            >
              <Plus className="w-4 h-4 mr-2" aria-hidden="true" />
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
                    <span className="text-[#00f3ff]">{targetUrl}</span>
                  </h3>
                  <button
                    onClick={() => setShowScheduleForm(false)}
                    aria-label="Close schedule form"
                    className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-white/10 transition-colors"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>

                {/* Frequency */}
                <div>
                  <label className="text-xs text-muted-foreground mb-2 block">Frequency</label>
                  <div className="flex gap-2" role="radiogroup" aria-label="Scan frequency">
                    {(["hourly", "daily", "weekly"] as const).map((freq) => (
                      <button
                        key={freq}
                        onClick={() => setScheduleFreq(freq)}
                        role="radio"
                        aria-checked={scheduleFreq === freq}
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
                    aria-label="Email notification address"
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
                    aria-label="Slack webhook URL"
                    className="w-full glass rounded-lg px-3 py-2 text-sm bg-transparent border border-white/10 outline-none text-foreground placeholder:text-muted-foreground focus:border-[#00f3ff]/30 transition-colors"
                  />
                </div>

                <Button
                  onClick={onCreateSchedule}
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
                  onClick={() => onDeleteSchedule(sched.id)}
                  disabled={deletingScheduleId === sched.id}
                  className="p-2 rounded-lg text-muted-foreground hover:text-red-400 hover:bg-red-400/10 transition-colors disabled:opacity-50"
                  title="Delete schedule"
                  aria-label={`Delete schedule for ${sched.target_url}`}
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
    </motion.div>
  );
}
