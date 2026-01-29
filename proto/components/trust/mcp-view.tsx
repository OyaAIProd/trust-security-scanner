"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Shield,
  AlertTriangle,
  FileCode,
  Check,
  X,
  Book,
  ChevronLeft,
  Bot,
  Sparkles,
  Copy,
  Terminal,
  Settings,
  Play,
  Monitor,
  Code2,
  ExternalLink,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AppState } from "@/app/page";

interface MCPViewProps {
  onNavigate: (state: AppState) => void;
}

type TabType = "demo" | "setup";

const codeLines = [
  { num: 1, content: "// api/stripe/webhook.ts", type: "comment" },
  { num: 2, content: 'import Stripe from "stripe";', type: "import" },
  { num: 3, content: "", type: "empty" },
  { num: 4, content: "const config = {", type: "code" },
  { num: 5, content: '  apiVersion: "2024-06-20",', type: "code" },
  { num: 6, content: "  timeout: 10000,", type: "code" },
  { num: 7, content: "};", type: "code" },
  { num: 8, content: "", type: "empty" },
  { num: 9, content: "// Initialize Stripe client", type: "comment" },
  { num: 10, content: "const stripe = new Stripe(", type: "code" },
  { num: 11, content: '  "sk_live_51H7abcDEF123456789..."', type: "danger" },
  { num: 12, content: ");", type: "code" },
  { num: 13, content: "", type: "empty" },
  { num: 14, content: "export async function POST(request: Request) {", type: "code" },
  { num: 15, content: "  const body = await request.text();", type: "code" },
  { num: 16, content: '  const sig = request.headers.get("stripe-signature");', type: "code" },
  { num: 17, content: "", type: "empty" },
  { num: 18, content: "  try {", type: "code" },
  { num: 19, content: "    const event = stripe.webhooks.constructEvent(", type: "code" },
  { num: 20, content: "      body,", type: "code" },
  { num: 21, content: "      sig!,", type: "code" },
  { num: 22, content: "      process.env.STRIPE_WEBHOOK_SECRET!", type: "code" },
  { num: 23, content: "    );", type: "code" },
];

const chatMessages = [
  {
    id: 1,
    type: "system",
    content: "Trust MCP connected to your workspace.",
    time: "10:42 AM",
  },
  {
    id: 2,
    type: "alert",
    content:
      "Security Alert: I detected an exposed API key on line 11. The Stripe secret key 'sk_live_51H7abc...' should never be hardcoded in source files.",
    time: "10:42 AM",
  },
  {
    id: 3,
    type: "ai",
    content:
      "Should I move this to a secure .env file and update your .gitignore to prevent accidental commits?",
    time: "10:42 AM",
  },
];

const MCP_URL = "https://trust-api-144011703035.asia-northeast3.run.app/mcp";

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
  const [actionTaken, setActionTaken] = useState<string | null>(null);
  const [showFixedCode, setShowFixedCode] = useState(false);
  const [activeTab, setActiveTab] = useState<TabType>("setup");
  const [selectedConfig, setSelectedConfig] = useState<keyof typeof mcpConfigs>("claudeDesktop");
  const [copiedConfig, setCopiedConfig] = useState(false);

  const handleAction = (action: string) => {
    setActionTaken(action);
    if (action === "move") {
      setShowFixedCode(true);
    }
  };

  const copyConfig = async () => {
    await navigator.clipboard.writeText(mcpConfigs[selectedConfig].config);
    setCopiedConfig(true);
    setTimeout(() => setCopiedConfig(false), 2000);
  };

  const fixedCodeLines = codeLines.map((line) => {
    if (line.num === 11) {
      return { ...line, content: "  process.env.STRIPE_SECRET_KEY!", type: "success" as const };
    }
    return line;
  });

  const displayLines = showFixedCode ? fixedCodeLines : codeLines;

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header */}
      <header className="flex items-center justify-between px-6 py-4 border-b border-border/50">
        <div className="flex items-center gap-4">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onNavigate("dashboard")}
            className="text-muted-foreground hover:text-foreground"
          >
            <ChevronLeft className="w-4 h-4 mr-1" />
            Back to Dashboard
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

      {/* Tab Navigation */}
      <div className="flex justify-center border-b border-border/50 bg-secondary/20">
        <div className="flex gap-1 p-1">
          <button
            onClick={() => setActiveTab("setup")}
            className={`flex items-center gap-2 px-6 py-2.5 rounded-lg text-sm font-medium transition-all ${
              activeTab === "setup"
                ? "bg-[#00f3ff]/10 text-[#00f3ff] border border-[#00f3ff]/30"
                : "text-muted-foreground hover:text-foreground hover:bg-secondary/50"
            }`}
          >
            <Settings className="w-4 h-4" />
            Setup Guide
          </button>
          <button
            onClick={() => setActiveTab("demo")}
            className={`flex items-center gap-2 px-6 py-2.5 rounded-lg text-sm font-medium transition-all ${
              activeTab === "demo"
                ? "bg-[#00f3ff]/10 text-[#00f3ff] border border-[#00f3ff]/30"
                : "text-muted-foreground hover:text-foreground hover:bg-secondary/50"
            }`}
          >
            <Play className="w-4 h-4" />
            Live Demo
          </button>
        </div>
      </div>

      {/* Content */}
      <AnimatePresence mode="wait">
        {activeTab === "setup" ? (
          <motion.div
            key="setup"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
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

              {/* CTA */}
              <div className="text-center">
                <Button
                  onClick={() => setActiveTab("demo")}
                  className="bg-[#00f3ff] text-background hover:bg-[#00f3ff]/90 px-8"
                >
                  <Play className="w-4 h-4 mr-2" />
                  See Live Demo
                </Button>
                <a
                  href="https://github.com/trust-security/trust-mcp-server"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ml-4 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-[#00f3ff] transition-colors"
                >
                  View on GitHub
                  <ExternalLink className="w-4 h-4" />
                </a>
              </div>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="demo"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="flex-1 flex flex-col lg:flex-row"
          >
            {/* Code Editor Pane */}
            <motion.div
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.5 }}
              className="flex-1 flex flex-col border-r border-border/50"
            >
              {/* Editor Header */}
              <div className="flex items-center gap-3 px-4 py-3 border-b border-border/50 bg-secondary/30">
                <FileCode className="w-4 h-4 text-muted-foreground" />
                <span className="text-sm font-mono text-foreground">
                  api/stripe/webhook.ts
                </span>
                {showFixedCode && (
                  <span className="px-2 py-0.5 text-xs rounded bg-green-400/20 text-green-400 flex items-center gap-1">
                    <Check className="w-3 h-3" />
                    Secured
                  </span>
                )}
              </div>

              {/* Code Content */}
              <div className="flex-1 overflow-auto bg-[#0a0a0f] p-4">
                <pre className="font-mono text-sm leading-6">
                  {displayLines.map((line) => (
                    <motion.div
                      key={line.num}
                      initial={showFixedCode && line.num === 11 ? { backgroundColor: "rgba(0, 243, 255, 0.2)" } : {}}
                      animate={showFixedCode && line.num === 11 ? { backgroundColor: "rgba(74, 222, 128, 0.1)" } : {}}
                      transition={{ duration: 0.5 }}
                      className={`flex ${
                        line.type === "danger" && !showFixedCode
                          ? "bg-red-400/10 -mx-4 px-4"
                          : line.type === "success"
                            ? "bg-green-400/10 -mx-4 px-4"
                            : ""
                      }`}
                    >
                      <span className="w-8 text-right pr-4 text-muted-foreground/50 select-none">
                        {line.num}
                      </span>
                      <code
                        className={`${
                          line.type === "comment"
                            ? "text-muted-foreground"
                            : line.type === "import"
                              ? "text-purple-400"
                              : line.type === "danger" && !showFixedCode
                                ? "text-red-400"
                                : line.type === "success"
                                  ? "text-green-400"
                                  : "text-foreground"
                        }`}
                      >
                        {line.content}
                      </code>
                      {line.type === "danger" && !showFixedCode && (
                        <motion.span
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          className="ml-4 flex items-center gap-1 text-xs text-red-400"
                        >
                          <AlertTriangle className="w-3 h-3" />
                          Exposed Secret
                        </motion.span>
                      )}
                    </motion.div>
                  ))}
                </pre>
              </div>
            </motion.div>

            {/* AI Chat Sidebar */}
            <motion.div
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.5, delay: 0.2 }}
              className="w-full lg:w-96 flex flex-col bg-secondary/20"
            >
              {/* Chat Header */}
              <div className="flex items-center gap-3 px-4 py-3 border-b border-border/50">
                <div className="w-8 h-8 rounded-lg bg-[#00f3ff]/10 flex items-center justify-center">
                  <Bot className="w-5 h-5 text-[#00f3ff]" />
                </div>
                <div>
                  <span className="text-sm font-medium text-foreground">
                    Trust MCP
                  </span>
                  <p className="text-xs text-muted-foreground">AI Security Assistant</p>
                </div>
              </div>

              {/* Chat Messages */}
              <div className="flex-1 overflow-auto p-4 space-y-4">
                {chatMessages.map((msg, index) => (
                  <motion.div
                    key={msg.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.4, delay: 0.3 + index * 0.15 }}
                    className={`${
                      msg.type === "system"
                        ? "text-center"
                        : msg.type === "alert"
                          ? ""
                          : ""
                    }`}
                  >
                    {msg.type === "system" ? (
                      <span className="text-xs text-muted-foreground px-3 py-1 rounded-full glass inline-block">
                        {msg.content}
                      </span>
                    ) : (
                      <div
                        className={`glass rounded-2xl p-4 ${
                          msg.type === "alert" ? "border border-red-400/30" : ""
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          {msg.type === "alert" ? (
                            <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
                          ) : (
                            <Sparkles className="w-5 h-5 text-[#00f3ff] shrink-0 mt-0.5" />
                          )}
                          <div>
                            <p className="text-sm text-foreground leading-relaxed">
                              {msg.content}
                            </p>
                            <span className="text-xs text-muted-foreground mt-2 block">
                              {msg.time}
                            </span>
                          </div>
                        </div>
                      </div>
                    )}
                  </motion.div>
                ))}

                {/* Success Message */}
                <AnimatePresence>
                  {actionTaken && (
                    <motion.div
                      initial={{ opacity: 0, y: 10, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -10 }}
                      className="glass rounded-2xl p-4 border border-green-400/30"
                    >
                      <div className="flex items-start gap-3">
                        <Check className="w-5 h-5 text-green-400 shrink-0 mt-0.5" />
                        <div>
                          <p className="text-sm text-foreground leading-relaxed">
                            {actionTaken === "move"
                              ? "Done! I've moved your Stripe secret key to `.env` and added `.env` to your `.gitignore`. The webhook file now uses `process.env.STRIPE_SECRET_KEY` instead."
                              : actionTaken === "ignore"
                                ? "Got it. I'll ignore this warning for now. You can always come back to fix it later."
                                : "Opening the documentation for secure API key management..."}
                          </p>
                          <span className="text-xs text-muted-foreground mt-2 block">
                            Just now
                          </span>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Action Buttons */}
              <div className="p-4 border-t border-border/50">
                {!actionTaken ? (
                  <div className="space-y-3">
                    <Button
                      onClick={() => handleAction("move")}
                      className="w-full bg-[#00f3ff] text-background hover:bg-[#00f3ff]/90"
                    >
                      <Check className="w-4 h-4 mr-2" />
                      Move to .env
                    </Button>
                    <div className="grid grid-cols-2 gap-3">
                      <Button
                        variant="outline"
                        onClick={() => handleAction("ignore")}
                        className="border-border text-muted-foreground hover:text-foreground hover:bg-secondary"
                      >
                        <X className="w-4 h-4 mr-2" />
                        Ignore
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => handleAction("docs")}
                        className="border-[#00f3ff]/30 text-[#00f3ff] hover:bg-[#00f3ff]/10"
                      >
                        <Book className="w-4 h-4 mr-2" />
                        View Docs
                      </Button>
                    </div>
                  </div>
                ) : (
                  <Button
                    onClick={() => setActiveTab("setup")}
                    className="w-full bg-[#00f3ff] text-background hover:bg-[#00f3ff]/90"
                  >
                    <Settings className="w-4 h-4 mr-2" />
                    Set Up MCP Now
                  </Button>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
