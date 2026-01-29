"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import {
  Shield,
  FileCode,
  Check,
  Book,
  ChevronLeft,
  Bot,
  Sparkles,
  Copy,
  Terminal,
  Settings,
  Monitor,
  Code2,
  ExternalLink,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AppState } from "@/app/page";

interface MCPViewProps {
  onNavigate: (state: AppState) => void;
}

const MCP_URL = "https://trust-backend-knnd76vaqq-du.a.run.app/mcp";

const mcpConfigs = {
  claudeDesktop: {
    name: "Claude Desktop",
    icon: Monitor,
    path: "~/Library/Application Support/Claude/claude_desktop_config.json",
    pathWindows: "%APPDATA%\\Claude\\claude_desktop_config.json",
    config: `{
  "mcpServers": {
    "trust-security": {
      "type": "http",
      "url": "${MCP_URL}"
    }
  }
}`,
  },
  claudeCode: {
    name: "Claude Code",
    icon: Terminal,
    path: "Terminal (one-liner)",
    config: `claude mcp add --transport http trust-security "${MCP_URL}"`,
    isCommand: true,
  },
  cursor: {
    name: "Cursor IDE",
    icon: Code2,
    path: "Settings > MCP",
    config: `{
  "trust-security": {
    "type": "http",
    "url": "${MCP_URL}"
  }
}`,
  },
};

const tools = [
  {
    name: "scan_url",
    description: "Scan a website for security vulnerabilities",
    example: '"Scan https://my-app.com for vulnerabilities"',
  },
  {
    name: "check_secrets",
    description: "Find exposed API keys and credentials in code",
    example: '"Check this code for exposed secrets"',
  },
  {
    name: "analyze_code_security",
    description: "Detect SQL injection, XSS, and other issues",
    example: '"Is this code vulnerable to SQL injection?"',
  },
  {
    name: "get_fix_suggestion",
    description: "Get AI-powered fix suggestions",
    example: '"How do I fix this XSS vulnerability?"',
  },
];

export function MCPView({ onNavigate }: MCPViewProps) {
  const [selectedConfig, setSelectedConfig] = useState<keyof typeof mcpConfigs>("claudeDesktop");
  const [copiedConfig, setCopiedConfig] = useState(false);

  const copyConfig = async () => {
    await navigator.clipboard.writeText(mcpConfigs[selectedConfig].config);
    setCopiedConfig(true);
    setTimeout(() => setCopiedConfig(false), 2000);
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header */}
      <header className="flex items-center justify-between px-6 py-4 border-b border-border/50">
        <div className="flex items-center gap-4">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onNavigate("landing")}
            className="text-muted-foreground hover:text-foreground"
          >
            <ChevronLeft className="w-4 h-4 mr-1" />
            Back to Home
          </Button>
        </div>
        <div className="flex items-center gap-3">
          <Shield className="w-6 h-6 text-[#00f3ff]" />
          <span className="font-semibold text-foreground">Trust MCP Server</span>
          <span className="px-2 py-1 text-xs rounded-full bg-green-400/10 text-green-400 border border-green-400/30">
            Available
          </span>
        </div>
        <div className="w-32" />
      </header>

      {/* Content */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex-1 overflow-auto"
      >
        <div className="max-w-5xl mx-auto p-8">
          {/* Hero Section */}
          <div className="text-center mb-12">
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-[#00f3ff]/10 border border-[#00f3ff]/30 mb-4"
            >
              <Bot className="w-8 h-8 text-[#00f3ff]" />
            </motion.div>
            <h1 className="text-3xl font-bold text-foreground mb-3">
              Trust MCP Server
            </h1>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
              Get real-time security feedback while you code. Works with Claude Desktop, Claude Code, Cursor, and any MCP-compatible tool.
            </p>
          </div>

          {/* One-Line Install Notice */}
          <div className="glass rounded-2xl p-6 mb-8 border border-green-400/30">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-xl bg-green-400/10 flex items-center justify-center">
                <Check className="w-5 h-5 text-green-400" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-foreground">No Installation Required</h2>
                <p className="text-sm text-muted-foreground">HTTP transport - just add the URL to your config</p>
              </div>
            </div>
          </div>

          {/* Configuration */}
          <div className="glass rounded-2xl p-6 mb-8">
            <h2 className="text-lg font-semibold text-foreground mb-4 flex items-center gap-2">
              <Settings className="w-5 h-5 text-[#00f3ff]" />
              Add to Your Environment
            </h2>

            {/* Environment Selector */}
            <div className="flex gap-2 mb-6">
              {(Object.keys(mcpConfigs) as Array<keyof typeof mcpConfigs>).map((key) => {
                const config = mcpConfigs[key];
                const Icon = config.icon;
                return (
                  <button
                    key={key}
                    onClick={() => setSelectedConfig(key)}
                    className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                      selectedConfig === key
                        ? "bg-[#00f3ff]/10 text-[#00f3ff] border border-[#00f3ff]/30"
                        : "bg-secondary/50 text-muted-foreground hover:text-foreground border border-transparent"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {config.name}
                  </button>
                );
              })}
            </div>

            {/* Config Display */}
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <FileCode className="w-4 h-4" />
                <span className="font-mono">{mcpConfigs[selectedConfig].path}</span>
                {selectedConfig === "claudeDesktop" && (
                  <span className="text-xs">
                    (Windows: <code className="font-mono">{mcpConfigs[selectedConfig].pathWindows}</code>)
                  </span>
                )}
              </div>
              <div className="relative">
                <pre className="bg-[#0a0a0f] rounded-xl p-4 font-mono text-sm overflow-x-auto">
                  <code className="text-foreground">{mcpConfigs[selectedConfig].config}</code>
                </pre>
                <Button
                  onClick={copyConfig}
                  className="absolute top-3 right-3 bg-secondary/80 hover:bg-secondary"
                  size="sm"
                >
                  {copiedConfig ? (
                    <>
                      <Check className="w-4 h-4 mr-1 text-green-400" />
                      Copied!
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4 mr-1" />
                      Copy
                    </>
                  )}
                </Button>
              </div>
            </div>
          </div>

          {/* Available Tools */}
          <div className="glass rounded-2xl p-6 mb-8">
            <h2 className="text-lg font-semibold text-foreground mb-4 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[#00f3ff]" />
              Available Tools
            </h2>
            <div className="grid gap-4 md:grid-cols-2">
              {tools.map((tool) => (
                <div
                  key={tool.name}
                  className="bg-secondary/30 rounded-xl p-4 border border-border/50"
                >
                  <h3 className="font-mono text-sm text-[#00f3ff] mb-1">{tool.name}</h3>
                  <p className="text-sm text-muted-foreground mb-2">{tool.description}</p>
                  <div className="text-xs text-foreground/70 italic">{tool.example}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Links */}
          <div className="text-center">
            <a
              href="https://modelcontextprotocol.io/introduction"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-[#00f3ff] transition-colors mr-6"
            >
              <Book className="w-4 h-4" />
              Learn about MCP
              <ExternalLink className="w-4 h-4" />
            </a>
            <a
              href="https://github.com/anthropics/anthropic-cookbook/tree/main/misc/model_context_protocol"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-[#00f3ff] transition-colors"
            >
              MCP Examples
              <ExternalLink className="w-4 h-4" />
            </a>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
