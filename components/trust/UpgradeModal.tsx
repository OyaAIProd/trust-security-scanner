"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase";
import { createCheckoutSession } from "@/lib/api";
import { Shield, Zap, Clock, FileDown, CheckCircle2, X } from "lucide-react";

interface UpgradeModalProps {
  open: boolean;
  onClose: () => void;
  trigger?: string;
}

export function UpgradeModal({ open, onClose, trigger: _trigger }: UpgradeModalProps) {
  const [plan, setPlan] = useState<"monthly" | "yearly">("monthly");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleUpgrade = async () => {
    setLoading(true);
    setError(null);
    try {
      const supabase = createClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        await supabase.auth.signInWithOAuth({
          provider: "github",
          options: { redirectTo: `${window.location.origin}/auth/callback` },
        });
        return;
      }

      const { checkout_url } = await createCheckoutSession(plan, session.access_token);
      window.location.href = checkout_url;
    } catch (err) {
      setError(err instanceof Error ? err.message : "결제 페이지를 열 수 없습니다.");
      setLoading(false);
    }
  };

  const proFeatures = [
    { icon: Zap, text: "AI 분석 무제한 — 원인 분석 + 수정 코드" },
    { icon: Clock, text: "예약 스캔 — 매일/매주 자동 보안 점검" },
    { icon: FileDown, text: "PDF/CSV 내보내기" },
    { icon: Shield, text: "URL + GitHub 스캔 무제한" },
  ];

  return (
    <div
      className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="glass rounded-2xl border border-neon-cyan/20 max-w-lg w-full mx-4 p-6 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-bold text-neon-cyan flex items-center gap-2">
            <Shield className="w-5 h-5" />
            Trust Pro로 업그레이드
          </h2>
          <button
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Plan Tabs */}
        <div className="flex rounded-xl border border-white/10 p-1 mb-6">
          <button
            onClick={() => setPlan("monthly")}
            className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors ${
              plan === "monthly"
                ? "bg-neon-cyan text-black"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            월간
          </button>
          <button
            onClick={() => setPlan("yearly")}
            className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors ${
              plan === "yearly"
                ? "bg-neon-cyan text-black"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            연간
            <span className="ml-1 text-xs text-green-400">17% 절약</span>
          </button>
        </div>

        {/* Price Display */}
        <div className="text-center mb-6">
          {plan === "monthly" ? (
            <div>
              <div className="flex items-baseline justify-center gap-2">
                <span className="text-muted-foreground line-through text-lg">$12</span>
                <span className="text-4xl font-bold text-neon-cyan">$9.9</span>
                <span className="text-muted-foreground">/월</span>
              </div>
              <div className="mt-1 inline-block px-2 py-0.5 rounded-full bg-green-500/20 text-green-400 text-xs font-medium">
                오픈 이벤트 — 선착순 100명
              </div>
            </div>
          ) : (
            <div>
              <div className="flex items-baseline justify-center gap-2">
                <span className="text-4xl font-bold text-neon-cyan">$99</span>
                <span className="text-muted-foreground">/년</span>
              </div>
              <div className="mt-1 text-sm text-muted-foreground">월 $8.25 — 2개월 무료</div>
            </div>
          )}
        </div>

        {/* Features */}
        <ul className="space-y-3 mb-6">
          {proFeatures.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-center gap-3 text-sm">
              <CheckCircle2 className="w-4 h-4 text-neon-cyan shrink-0" />
              <span>{text}</span>
            </li>
          ))}
        </ul>

        {/* Error */}
        {error && (
          <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
            {error}
          </div>
        )}

        {/* CTA */}
        <button
          onClick={handleUpgrade}
          disabled={loading}
          className="w-full py-3 rounded-xl bg-neon-cyan text-black font-bold text-sm hover:bg-neon-cyan/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {loading ? "처리 중..." : "Pro 시작하기 →"}
        </button>

        <p className="text-center text-xs text-muted-foreground mt-3">
          신용카드로 결제 · 언제든 취소 가능 · 30일 환불 보장
        </p>
      </div>
    </div>
  );
}
