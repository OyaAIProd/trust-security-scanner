import type { Metadata } from "next";
import { HistoryClient } from "./history-client";

export const metadata: Metadata = {
  title: "스캔 이력 | Trust",
  description: "내가 스캔한 사이트들의 보안 점수 이력과 트렌드를 확인하세요.",
};

export default function HistoryPage() {
  return <HistoryClient />;
}
