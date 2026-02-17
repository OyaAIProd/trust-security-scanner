"use client";

import { Search } from "lucide-react";
import type { Severity, RepoVulnType } from "@/lib/types";
import { SEVERITY_CONFIGS, VULN_TYPE_CONFIGS } from "@/lib/types";

interface FilterBarProps {
  isRepoScan: boolean;
  totalCount: number;
  filteredCount: number;
  severityFilter: string | null;
  setSeverityFilter: (value: string | null) => void;
  searchQuery: string;
  setSearchQuery: (value: string) => void;
  repoVulnTypeFilter?: RepoVulnType | null;
  setRepoVulnTypeFilter?: (value: RepoVulnType | null) => void;
}

const severityButtons: { key: string | null; label: string }[] = [
  { key: null, label: "All" },
  { key: "critical", label: "Critical" },
  { key: "high", label: "High" },
  { key: "medium", label: "Medium" },
  { key: "low", label: "Low" },
  { key: "info", label: "Info" },
];

export function FilterBar({
  isRepoScan,
  totalCount,
  filteredCount,
  severityFilter,
  setSeverityFilter,
  searchQuery,
  setSearchQuery,
  repoVulnTypeFilter,
  setRepoVulnTypeFilter,
}: FilterBarProps) {
  if (totalCount === 0) return null;

  const hasActiveFilters = isRepoScan
    ? !!(severityFilter || searchQuery || repoVulnTypeFilter)
    : !!(severityFilter || searchQuery);

  return (
    <div className="mb-4 space-y-3">
      {isRepoScan ? (
        /* Repo scan filters: type + severity */
        <div className="flex flex-wrap items-center gap-2" role="toolbar" aria-label="Vulnerability filters">
          <button
            onClick={() => { setRepoVulnTypeFilter?.(null); setSeverityFilter(null); }}
            aria-pressed={!repoVulnTypeFilter && !severityFilter}
            className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
              !repoVulnTypeFilter && !severityFilter
                ? "bg-neon-cyan/20 text-neon-cyan border border-neon-cyan/30"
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
                onClick={() => { setRepoVulnTypeFilter?.(isActive ? null : type); setSeverityFilter(null); }}
                aria-pressed={isActive}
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
                aria-pressed={isActive}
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
      ) : (
        /* URL scan filters: severity only */
        <div className="flex flex-wrap items-center gap-2" role="toolbar" aria-label="Severity filters">
          {severityButtons.map((btn) => {
            const isActive = severityFilter === btn.key;
            const config = btn.key ? SEVERITY_CONFIGS[btn.key as Severity] : null;
            return (
              <button
                key={btn.label}
                onClick={() => setSeverityFilter(btn.key)}
                aria-pressed={isActive}
                className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
                  isActive
                    ? config
                      ? `${config.bgColor} ${config.color} border ${config.borderColor}`
                      : "bg-neon-cyan/20 text-neon-cyan border border-neon-cyan/30"
                    : "border border-white/10 text-muted-foreground hover:border-white/20 hover:text-foreground"
                }`}
              >
                {btn.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Search Input */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search vulnerabilities..."
          aria-label="Search vulnerabilities"
          className="w-full sm:w-80 glass rounded-lg pl-9 pr-4 py-2 text-sm bg-transparent border border-white/10 outline-none text-foreground placeholder:text-muted-foreground focus:border-neon-cyan/30 transition-colors"
        />
      </div>

      {hasActiveFilters && (
        <p className="text-xs text-muted-foreground">
          Showing {filteredCount} of {totalCount} vulnerabilities
        </p>
      )}
    </div>
  );
}
