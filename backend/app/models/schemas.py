"""
Trust Backend Pydantic Schemas
Data validation models for API requests and responses
"""

from datetime import datetime
from enum import Enum
from typing import Optional
from pydantic import BaseModel, Field, HttpUrl


class ScanMode(str, Enum):
    """Scan mode options"""
    TECH = "tech"
    QUICK = "quick"
    FULL = "full"
    CRITICAL = "critical"


class ScanStatus(str, Enum):
    """Scan status options"""
    PENDING = "pending"
    PROCESSING = "processing"
    COMPLETED = "completed"
    FAILED = "failed"


class Severity(str, Enum):
    """Vulnerability severity levels"""
    CRITICAL = "critical"
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"
    INFO = "info"


class ExportFormat(str, Enum):
    """Export format options"""
    PDF = "pdf"
    CSV = "csv"


class FixComplexity(str, Enum):
    """Fix complexity levels"""
    SIMPLE = "simple"
    MODERATE = "moderate"
    COMPLEX = "complex"


class VulnerabilityCategory(str, Enum):
    """Vulnerability categories"""
    API_LEAK = "api_leak"
    EXPOSURE = "exposure"
    MISCONFIG = "misconfig"
    CVE = "cve"
    PRIVACY_RISK = "privacy_risk"


# Request Schemas
class ScanRequest(BaseModel):
    """Request to start a new scan"""
    target_url: str = Field(..., description="URL to scan")
    scan_mode: ScanMode = Field(default=ScanMode.QUICK, description="Scan mode")


class AnalyzeRequest(BaseModel):
    """Request to analyze vulnerabilities with AI"""
    scan_id: str = Field(..., description="Scan ID to analyze")
    vulnerability_ids: Optional[list[str]] = Field(
        default=None,
        description="Specific vulnerability IDs to analyze (empty for all)"
    )


# Response Schemas
class ScanStartResponse(BaseModel):
    """Response when scan is started"""
    scan_id: str
    status: ScanStatus
    target_url: str
    created_at: datetime


class VulnerabilitySummary(BaseModel):
    """Summary counts by severity"""
    critical: int = 0
    high: int = 0
    medium: int = 0
    low: int = 0
    info: int = 0


class VulnerabilityBase(BaseModel):
    """Base vulnerability data from Nuclei"""
    id: str
    template_id: str
    name: str
    severity: Severity
    matched_at: str
    extracted_results: list[str] = []
    ai_analyzed: bool = False
    is_fixed: bool = False


class VulnerabilityWithAnalysis(VulnerabilityBase):
    """Vulnerability with AI analysis"""
    category: Optional[VulnerabilityCategory] = None
    description: Optional[str] = None
    impact: Optional[str] = None
    before_code: Optional[str] = None
    after_code: Optional[str] = None
    fix_steps: Optional[list[str]] = None
    fix_complexity: Optional[FixComplexity] = None
    reference_urls: Optional[list[str]] = None


class ScanStatusResponse(BaseModel):
    """Response for scan status check"""
    scan_id: str
    status: ScanStatus
    target_url: str
    progress: Optional[int] = None
    current_stage: Optional[str] = None
    score: Optional[int] = None
    grade: Optional[str] = None
    summary: Optional[VulnerabilitySummary] = None
    vulnerabilities: list[VulnerabilityBase] = []
    error_message: Optional[str] = None
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None


class RecentScanItem(BaseModel):
    """A single recent scan entry"""
    scan_id: str
    target_url: str
    score: Optional[int] = None
    grade: Optional[str] = None
    summary: Optional[VulnerabilitySummary] = None
    scan_mode: Optional[str] = None
    created_at: datetime
    completed_at: Optional[datetime] = None


class RecentScansResponse(BaseModel):
    """Response for recent scans list"""
    scans: list[RecentScanItem]


class AnalyzeResponse(BaseModel):
    """Response from AI analysis"""
    analyzed_count: int
    vulnerabilities: list[VulnerabilityWithAnalysis]


class ScoreDistributionBucket(BaseModel):
    """A single bucket in the score histogram"""
    range: str
    count: int


class BenchmarkResponse(BaseModel):
    """Benchmark statistics for all completed scans"""
    total_scans: int
    avg_score: float
    median_score: float
    score_distribution: list[ScoreDistributionBucket]
    percentile: Optional[float] = None


# Scheduled Scans
class ScheduledScanCreate(BaseModel):
    """Request to create a scheduled scan"""
    target_url: str = Field(..., description="URL to scan on schedule")
    cron_expression: str = Field(default="0 * * * *", description="Cron expression (default: every hour)")
    notification_email: Optional[str] = Field(default=None, description="Email for scan result notifications")
    slack_webhook_url: Optional[str] = Field(default=None, description="Slack webhook URL for notifications")


class ScheduledScanResponse(BaseModel):
    """Response for a scheduled scan"""
    id: str
    target_url: str
    cron_expression: str
    notification_email: Optional[str] = None
    slack_webhook_url: Optional[str] = None
    last_run_at: Optional[datetime] = None
    next_run_at: Optional[datetime] = None
    enabled: bool = True
    created_at: datetime


class ScheduledScansListResponse(BaseModel):
    """Response for list of scheduled scans"""
    schedules: list[ScheduledScanResponse]


# Internal Schemas (for database)
class ScanCreate(BaseModel):
    """Schema for creating a scan in database"""
    target_url: str
    scan_mode: str = "quick"
    status: str = "pending"


class VulnerabilityCreate(BaseModel):
    """Schema for creating a vulnerability in database"""
    scan_id: str
    template_id: str
    name: str
    severity: str
    matched_at: str
    extracted_results: list[str] = []


class AIAnalysisResult(BaseModel):
    """Result from Claude AI analysis"""
    description: str
    impact: str
    category: VulnerabilityCategory
    before_code: str
    after_code: str
    fix_steps: list[str]
    fix_complexity: FixComplexity
    reference_urls: list[str] = []
