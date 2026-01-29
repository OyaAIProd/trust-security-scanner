"use client";

import React from "react"

import { useState } from "react";
import { motion } from "framer-motion";
import { Shield, Github, Globe, Sparkles, Lock, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";

interface LandingViewProps {
  onStartScan: (target: string) => void | Promise<void>;
}

export function LandingView({ onStartScan }: LandingViewProps) {
  const [inputValue, setInputValue] = useState("");
  const [isFocused, setIsFocused] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (inputValue.trim()) {
      onStartScan(inputValue.trim());
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header */}
      <header className="relative z-10 flex items-center justify-between px-6 py-4 md:px-12">
        <motion.div
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5 }}
          className="flex items-center gap-3"
        >
          <div className="relative">
            <Shield className="w-8 h-8 text-[#00f3ff]" />
            <div className="absolute inset-0 w-8 h-8 bg-[#00f3ff]/30 blur-lg" />
          </div>
          <span className="text-xl font-semibold tracking-tight text-foreground">
            Trust
          </span>
        </motion.div>

        <motion.nav
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="hidden md:flex items-center gap-8"
        >
          <a
            href="#features"
            className="text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            Features
          </a>
          <a
            href="#pricing"
            className="text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            Pricing
          </a>
          <a
            href="#docs"
            className="text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            Docs
          </a>
          <Button
            variant="outline"
            size="sm"
            className="border-[#00f3ff]/30 text-[#00f3ff] hover:bg-[#00f3ff]/10 hover:border-[#00f3ff]/50 bg-transparent"
          >
            Sign In
          </Button>
        </motion.nav>
      </header>

      {/* Hero Section */}
      <div className="flex-1 flex flex-col items-center justify-center px-6 py-12 md:py-20">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.2 }}
          className="text-center max-w-4xl mx-auto"
        >
          {/* Badge */}
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5, delay: 0.3 }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full glass mb-8"
          >
            <Sparkles className="w-4 h-4 text-[#00f3ff]" />
            <span className="text-sm text-muted-foreground">
              AI-Powered Security Analysis
            </span>
          </motion.div>

          {/* Headline */}
          <h1 className="text-4xl md:text-6xl lg:text-7xl font-bold tracking-tight text-foreground mb-6 text-balance">
            Secure Your Vibe:{" "}
            <span className="text-[#00f3ff] neon-text">AI-Native</span> Security
            for Indie Devs
          </h1>

          <p className="text-lg md:text-xl text-muted-foreground max-w-2xl mx-auto mb-12 text-pretty">
            Scan your repositories and URLs for vulnerabilities, API leaks, and
            privacy risks. Get AI-powered fixes in seconds.
          </p>

          {/* Input Area */}
          <form onSubmit={handleSubmit} className="w-full max-w-2xl mx-auto">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.4 }}
              className={`relative glass-strong rounded-2xl p-2 transition-all duration-300 ${
                isFocused ? "neon-border neon-glow" : ""
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2 px-4 py-3 text-muted-foreground">
                  <Globe className="w-5 h-5" />
                  <span className="hidden sm:inline text-sm">or</span>
                  <Github className="w-5 h-5" />
                </div>
                <input
                  type="text"
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  onFocus={() => setIsFocused(true)}
                  onBlur={() => setIsFocused(false)}
                  placeholder="Enter URL or GitHub Repository"
                  className="flex-1 bg-transparent border-none outline-none text-foreground placeholder:text-muted-foreground text-lg py-3"
                />
                <Button
                  type="submit"
                  disabled={!inputValue.trim()}
                  className="bg-[#00f3ff] text-background hover:bg-[#00f3ff]/90 font-semibold px-6 py-6 rounded-xl disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Zap className="w-5 h-5 mr-2" />
                  Scan Now
                </Button>
              </div>
            </motion.div>
          </form>

          {/* Quick examples */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5, delay: 0.6 }}
            className="flex flex-wrap items-center justify-center gap-3 mt-6"
          >
            <span className="text-sm text-muted-foreground">Try:</span>
            {[
              "http://testphp.vulnweb.com",
              "https://juice-shop.herokuapp.com",
            ].map((example) => (
              <button
                key={example}
                type="button"
                onClick={() => setInputValue(example)}
                className="text-sm px-3 py-1 rounded-lg bg-[#00f3ff]/10 text-[#00f3ff]/80 hover:bg-[#00f3ff]/20 hover:text-[#00f3ff] transition-all cursor-pointer border border-[#00f3ff]/20 hover:border-[#00f3ff]/40"
              >
                {example}
              </button>
            ))}
          </motion.div>
        </motion.div>

        {/* Feature Cards */}
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.7 }}
          className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-5xl mx-auto mt-20 px-4"
        >
          {[
            {
              icon: Shield,
              title: "Vulnerability Scanning",
              description:
                "Deep analysis of your codebase for security vulnerabilities using AI-powered detection.",
            },
            {
              icon: Lock,
              title: "API Key Detection",
              description:
                "Find exposed secrets, API keys, and credentials before they become a breach.",
            },
            {
              icon: Sparkles,
              title: "AI Fix Assistant",
              description:
                "Get instant, AI-generated fixes with explanations tailored for developers.",
            },
          ].map((feature, index) => (
            <motion.div
              key={feature.title}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.8 + index * 0.1 }}
              className="glass rounded-2xl p-6 hover:bg-white/[0.04] transition-colors group"
            >
              <div className="w-12 h-12 rounded-xl bg-[#00f3ff]/10 flex items-center justify-center mb-4 group-hover:bg-[#00f3ff]/20 transition-colors">
                <feature.icon className="w-6 h-6 text-[#00f3ff]" />
              </div>
              <h3 className="text-lg font-semibold text-foreground mb-2">
                {feature.title}
              </h3>
              <p className="text-sm text-muted-foreground leading-relaxed">
                {feature.description}
              </p>
            </motion.div>
          ))}
        </motion.div>
      </div>
    </div>
  );
}
