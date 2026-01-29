"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Shield,
  AlertTriangle,
  FileCode,
  MessageSquare,
  Check,
  X,
  Book,
  ChevronLeft,
  Bot,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AppState } from "@/app/page";

interface MCPViewProps {
  onNavigate: (state: AppState) => void;
}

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
      "⚠️ Security Alert: I detected an exposed API key on line 11. The Stripe secret key 'sk_live_51H7abc...' should never be hardcoded in source files.",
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

export function MCPView({ onNavigate }: MCPViewProps) {
  const [actionTaken, setActionTaken] = useState<string | null>(null);
  const [showFixedCode, setShowFixedCode] = useState(false);

  const handleAction = (action: string) => {
    setActionTaken(action);
    if (action === "move") {
      setShowFixedCode(true);
    }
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
        <button
          onClick={() => onNavigate("landing")}
          className="flex items-center gap-3 hover:opacity-80 transition-opacity cursor-pointer"
        >
          <Shield className="w-6 h-6 text-[#00f3ff]" />
          <span className="font-semibold text-foreground">Trust MCP Server</span>
          <span className="px-2 py-1 text-xs rounded-full bg-[#00f3ff]/10 text-[#00f3ff] border border-[#00f3ff]/30">
            Connected
          </span>
        </button>
        <div className="w-32" /> {/* Spacer for alignment */}
      </header>

      {/* Split Pane IDE */}
      <div className="flex-1 flex flex-col lg:flex-row">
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
                onClick={() => onNavigate("dashboard")}
                variant="outline"
                className="w-full border-[#00f3ff]/30 text-[#00f3ff] hover:bg-[#00f3ff]/10"
              >
                <ChevronLeft className="w-4 h-4 mr-2" />
                Return to Dashboard
              </Button>
            )}
          </div>
        </motion.div>
      </div>
    </div>
  );
}
