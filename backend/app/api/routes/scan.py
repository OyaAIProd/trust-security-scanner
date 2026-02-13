"""
Trust Backend Scan API Routes
POST /api/scan - Start a new scan
GET /api/scan/{scan_id} - Get scan status and results
"""

import asyncio
import ipaddress
import socket
from datetime import datetime
from typing import Optional
from urllib.parse import urlparse

from fastapi import APIRouter, HTTPException, BackgroundTasks, Request

from app.models.schemas import (
    ScanRequest,
    ScanStartResponse,
    ScanStatusResponse,
    ScanStatus,
    ScanMode,
    ScanCreate,
    VulnerabilityBase,
    VulnerabilitySummary,
    RecentScanItem,
    RecentScansResponse,
)
from app.config import get_settings
from app.services.supabase_client import get_supabase_service
from app.services.nuclei_scanner import NucleiScanner, calculate_score, diagnose_nuclei_environment, INFO_SEVERITY_OVERRIDE

# SSRF protection: blocked hostnames (cloud metadata endpoints)
BLOCKED_HOSTNAMES = {
    "metadata.google.internal",
    "metadata.goog",
    "169.254.169.254",
}

# Private/reserved IP networks that must not be scanned
PRIVATE_NETWORKS = [
    ipaddress.ip_network("10.0.0.0/8"),
    ipaddress.ip_network("172.16.0.0/12"),
    ipaddress.ip_network("192.168.0.0/16"),
    ipaddress.ip_network("127.0.0.0/8"),
    ipaddress.ip_network("169.254.0.0/16"),
    ipaddress.ip_network("::1/128"),
]


def validate_scan_target(url: str) -> None:
    """Validate that the scan target URL does not point to internal/private resources."""
    parsed = urlparse(url)
    hostname = parsed.hostname

    if not hostname:
        raise HTTPException(status_code=400, detail="Invalid URL: no hostname found")

    # Block known cloud metadata hostnames
    if hostname.lower() in BLOCKED_HOSTNAMES:
        raise HTTPException(status_code=400, detail="Scanning internal cloud metadata endpoints is not allowed")

    # Block localhost aliases
    if hostname.lower() in ("localhost", "0.0.0.0"):
        raise HTTPException(status_code=400, detail="Scanning localhost is not allowed")

    # Resolve DNS and check all resulting IPs
    try:
        addrinfos = socket.getaddrinfo(hostname, None)
    except socket.gaierror:
        raise HTTPException(status_code=400, detail=f"Could not resolve hostname: {hostname}")

    for family, _, _, _, sockaddr in addrinfos:
        ip_str = sockaddr[0]
        try:
            ip = ipaddress.ip_address(ip_str)
        except ValueError:
            continue
        for network in PRIVATE_NETWORKS:
            if ip in network:
                raise HTTPException(
                    status_code=400,
                    detail="Scanning private/internal IP addresses is not allowed",
                )


router = APIRouter(prefix="/api", tags=["scan"])

# 모드별 예상 스캔 시간 (초) - 진행률 계산용
# 타임아웃보다 약간 짧게 설정하여 90%에서 멈추지 않도록
SCAN_EXPECTED_TIMES = {
    ScanMode.TECH: 100,
    ScanMode.QUICK: 270,   # 타임아웃 300초
    ScanMode.FULL: 540,    # 타임아웃 600초
    ScanMode.CRITICAL: 270,
}


@router.post("/scan", response_model=ScanStartResponse)
async def start_scan(
    request: ScanRequest,
    background_tasks: BackgroundTasks,
):
    """
    Start a new security scan

    - **target_url**: URL to scan
    - **scan_mode**: Scan mode (tech, quick, full, critical)
    """
    supabase = get_supabase_service()

    # Validate URL
    target_url = request.target_url.strip()
    if not target_url:
        raise HTTPException(status_code=400, detail="Target URL is required")

    # Normalize URL
    if not target_url.startswith(("http://", "https://")):
        target_url = f"https://{target_url}"

    # SSRF protection: block internal/private targets
    validate_scan_target(target_url)

    # Create scan record
    scan_data = ScanCreate(
        target_url=target_url,
        scan_mode=request.scan_mode.value,
        status="pending"
    )

    try:
        scan = await supabase.create_scan(scan_data)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to create scan: {str(e)}")

    # Start scan in background
    background_tasks.add_task(
        run_scan_background,
        scan["id"],
        target_url,
        request.scan_mode
    )

    return ScanStartResponse(
        scan_id=scan["id"],
        status=ScanStatus.PROCESSING,
        target_url=target_url,
        created_at=datetime.fromisoformat(scan["created_at"].replace("Z", "+00:00"))
    )


@router.get("/scans/recent", response_model=RecentScansResponse)
async def get_recent_scans(limit: int = 20):
    """
    Get recent completed scans

    - **limit**: Maximum number of scans to return (default 20, max 50)
    """
    limit = min(max(limit, 1), 50)
    supabase = get_supabase_service()

    scans = await supabase.get_recent_scans(limit)

    items = []
    for s in scans:
        items.append(RecentScanItem(
            scan_id=s["id"],
            target_url=s["target_url"],
            score=s.get("score"),
            grade=s.get("grade"),
            summary=s.get("summary"),
            scan_mode=s.get("scan_mode"),
            created_at=datetime.fromisoformat(s["created_at"].replace("Z", "+00:00")),
            completed_at=datetime.fromisoformat(s["completed_at"].replace("Z", "+00:00")) if s.get("completed_at") else None,
        ))

    return RecentScansResponse(scans=items)


@router.get("/scan/{scan_id}", response_model=ScanStatusResponse)
async def get_scan_status(scan_id: str):
    """
    Get scan status and results

    - **scan_id**: UUID of the scan
    """
    supabase = get_supabase_service()

    # Get scan record
    scan = await supabase.get_scan(scan_id)

    if not scan:
        raise HTTPException(status_code=404, detail="Scan not found")

    # Get vulnerabilities if scan is completed
    vulnerabilities = []
    summary = None

    if scan["status"] in ["completed", "processing"]:
        vuln_records = await supabase.get_vulnerabilities_by_scan(scan_id)

        # Reclassify info severities based on INFO_SEVERITY_OVERRIDE
        for v in vuln_records:
            if v.get("severity", "").lower() == "info":
                tid = v.get("template_id", "").lower()
                for pattern, deduction in INFO_SEVERITY_OVERRIDE.items():
                    if pattern in tid:
                        if deduction >= 5:
                            v["severity"] = "high"
                        elif deduction >= 3:
                            v["severity"] = "medium"
                        elif deduction >= 2:
                            v["severity"] = "low"
                        break

        # Sort by severity (critical first, info last)
        severity_order = {"critical": 0, "high": 1, "medium": 2, "low": 3, "info": 4}
        vuln_records.sort(key=lambda v: severity_order.get(v.get("severity", "info"), 5))

        vulnerabilities = [
            VulnerabilityBase(
                id=v["id"],
                template_id=v["template_id"],
                name=v["name"],
                severity=v["severity"],
                matched_at=v["matched_at"],
                extracted_results=v.get("extracted_results", []),
                ai_analyzed=v.get("ai_analyzed", False),
                is_fixed=v.get("is_fixed", False),
            )
            for v in vuln_records
        ]

        # Recalculate summary from reclassified severities
        summary = supabase.calculate_summary(vuln_records)

    # Calculate progress for processing scans
    progress = None
    current_stage = None

    if scan["status"] == "processing":
        # Estimate progress based on time elapsed and scan mode
        if scan.get("started_at"):
            started = datetime.fromisoformat(scan["started_at"].replace("Z", "+00:00"))
            elapsed = (datetime.utcnow().replace(tzinfo=started.tzinfo) - started).total_seconds()
            # 모드별 예상 시간 사용 (기본값 180초)
            scan_mode = ScanMode(scan.get("scan_mode", "quick"))
            expected_time = SCAN_EXPECTED_TIMES.get(scan_mode, 180)
            progress = min(int((elapsed / expected_time) * 90), 90)
        else:
            progress = 10
        current_stage = "scanning"

    elif scan["status"] == "completed":
        progress = 100
        current_stage = "complete"

    return ScanStatusResponse(
        scan_id=scan_id,
        status=ScanStatus(scan["status"]),
        target_url=scan["target_url"],
        progress=progress,
        current_stage=current_stage,
        score=scan.get("score"),
        grade=scan.get("grade"),
        summary=summary,
        vulnerabilities=vulnerabilities,
        error_message=scan.get("error_message"),
        started_at=datetime.fromisoformat(scan["started_at"].replace("Z", "+00:00")) if scan.get("started_at") else None,
        completed_at=datetime.fromisoformat(scan["completed_at"].replace("Z", "+00:00")) if scan.get("completed_at") else None
    )


async def run_scan_background(
    scan_id: str,
    target_url: str,
    scan_mode: ScanMode
):
    """Background task to run Nuclei scan"""
    supabase = get_supabase_service()

    try:
        # Update status to processing
        await supabase.update_scan_status(
            scan_id,
            ScanStatus.PROCESSING,
            started_at=datetime.utcnow().isoformat()
        )

        # Run Nuclei scan
        scanner = NucleiScanner(target_url, scan_id)
        findings = await scanner.run_scan(mode=scan_mode)

        # Save vulnerabilities to database
        if findings:
            await supabase.create_vulnerabilities_batch(scan_id, findings)

        # Calculate score and summary
        score, grade = calculate_score(findings)
        summary = supabase.calculate_summary(
            [{"severity": f.get("severity", "info")} for f in findings]
        )

        # Update scan as completed
        await supabase.update_scan_status(
            scan_id,
            ScanStatus.COMPLETED,
            score=score,
            grade=grade,
            summary=summary.model_dump(),
            completed_at=datetime.utcnow().isoformat()
        )

    except Exception as e:
        # Update scan as failed
        await supabase.update_scan_status(
            scan_id,
            ScanStatus.FAILED,
            error_message=str(e),
            completed_at=datetime.utcnow().isoformat()
        )


@router.get("/diagnose")
async def diagnose(request: Request):
    """
    Diagnose Nuclei environment
    Use this endpoint to troubleshoot Cloud Run issues.
    Protected by admin secret in production.
    """
    settings = get_settings()

    if settings.environment == "production":
        admin_secret = request.headers.get("X-Admin-Secret", "")
        if not settings.admin_secret or admin_secret != settings.admin_secret:
            raise HTTPException(status_code=403, detail="Forbidden")

    try:
        diagnostics = await diagnose_nuclei_environment()
        return {
            "status": "ok",
            "diagnostics": diagnostics
        }
    except Exception as e:
        return {
            "status": "error",
            "error": str(e)
        }


@router.patch("/vulnerability/{vuln_id}/fix")
async def mark_vulnerability_fixed(vuln_id: str):
    """
    Mark a vulnerability as fixed

    - **vuln_id**: UUID of the vulnerability
    """
    supabase = get_supabase_service()

    # Verify vulnerability exists
    vulns = await supabase.get_vulnerabilities_by_ids([vuln_id])
    if not vulns:
        raise HTTPException(status_code=404, detail="Vulnerability not found")

    try:
        result = await supabase.mark_vulnerability_fixed(vuln_id)
        return {"status": "ok", "vulnerability_id": vuln_id, "is_fixed": True}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to mark as fixed: {str(e)}")
