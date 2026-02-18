"use client";

import { useState, useEffect } from "react";
import { LazyMotion, domAnimation, m, AnimatePresence } from "framer-motion";
import { Globe, Bot, Shield } from "lucide-react";

const ONBOARDING_KEY = "trust_onboarding_done";

const STEPS = [
  {
    icon: Globe,
    title: "URL 또는 GitHub 입력",
    desc: "웹사이트 URL이나 GitHub 레포 주소를 입력하세요. 인디 개발자의 서비스를 즉시 스캔합니다.",
  },
  {
    icon: Bot,
    title: "AI가 취약점 분석",
    desc: "Nuclei로 취약점을 탐지하고, Claude AI가 한국어로 원인 분석과 수정 코드를 제공합니다.",
  },
  {
    icon: Shield,
    title: "보안 배지 발급",
    desc: "스캔 결과를 공유하고 Trust 배지를 발급받아 README.md에 삽입하세요.",
  },
];

export function OnboardingTour() {
  const [visible, setVisible] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);

  useEffect(() => {
    try {
      if (!localStorage.getItem(ONBOARDING_KEY)) {
        setVisible(true);
      }
    } catch {
      // localStorage unavailable
    }
  }, []);

  const handleClose = () => {
    try {
      localStorage.setItem(ONBOARDING_KEY, "1");
    } catch {
      // ignore
    }
    setVisible(false);
  };

  const handleNext = () => {
    if (currentStep < STEPS.length - 1) {
      setCurrentStep((s) => s + 1);
    } else {
      handleClose();
    }
  };

  if (!visible) return null;

  const step = STEPS[currentStep];
  const StepIcon = step.icon;

  return (
    <LazyMotion features={domAnimation}>
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboarding-title"
      >
        <m.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          transition={{ duration: 0.3 }}
          className="glass rounded-2xl p-8 max-w-md w-full"
        >
          <AnimatePresence mode="wait">
            <m.div
              key={currentStep}
              initial={{ opacity: 0, x: 30 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -30 }}
              transition={{ duration: 0.25 }}
              className="text-center"
            >
              <div className="w-16 h-16 rounded-2xl bg-neon-cyan/10 flex items-center justify-center mx-auto mb-6">
                <StepIcon className="w-8 h-8 text-neon-cyan" />
              </div>
              <h2 id="onboarding-title" className="text-xl font-bold text-foreground mb-3">
                {step.title}
              </h2>
              <p className="text-sm text-muted-foreground leading-relaxed">
                {step.desc}
              </p>
            </m.div>
          </AnimatePresence>

          {/* Step indicators */}
          <div className="flex items-center justify-center gap-2 mt-8 mb-6">
            {STEPS.map((_, i) => (
              <div
                key={i}
                className={`w-2 h-2 rounded-full transition-colors ${
                  i === currentStep ? "bg-neon-cyan" : "bg-white/20"
                }`}
              />
            ))}
          </div>

          {/* Buttons */}
          <div className="flex items-center justify-between">
            <button
              onClick={handleClose}
              className="text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              건너뛰기
            </button>
            <button
              onClick={handleNext}
              className="px-6 py-2.5 rounded-xl bg-neon-cyan text-background font-semibold text-sm hover:bg-neon-cyan/90 transition-colors"
            >
              {currentStep < STEPS.length - 1 ? "다음" : "시작하기"}
            </button>
          </div>
        </m.div>
      </div>
    </LazyMotion>
  );
}
