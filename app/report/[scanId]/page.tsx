import type { Metadata } from "next";
import { ReportClient } from "./report-client";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";

interface ReportPageProps {
  params: Promise<{ scanId: string }>;
}

export async function generateMetadata({ params }: ReportPageProps): Promise<Metadata> {
  const { scanId } = await params;

  try {
    const res = await fetch(`${API_URL}/api/scan/${scanId}`, {
      next: { revalidate: 60 },
    });

    if (!res.ok) {
      return {
        title: "Trust Security Report",
        description: "AI-powered security scan report",
      };
    }

    const data = await res.json();
    const grade = data.grade || "?";
    const score = data.score ?? "?";
    const target = data.target_url || "Unknown";
    const totalVulns = data.vulnerabilities?.length ?? 0;

    return {
      title: `Trust Security Report - Grade ${grade} (${score}/100)`,
      description: `Security scan for ${target}: Grade ${grade}, Score ${score}/100, ${totalVulns} findings detected.`,
      openGraph: {
        title: `Trust Security Report - Grade ${grade} (${score}/100)`,
        description: `Security scan for ${target}: Grade ${grade}, Score ${score}/100, ${totalVulns} findings detected.`,
        type: "website",
      },
    };
  } catch {
    return {
      title: "Trust Security Report",
      description: "AI-powered security scan report",
    };
  }
}

export default async function ReportPage({ params }: ReportPageProps) {
  const { scanId } = await params;
  return <ReportClient scanId={scanId} />;
}
