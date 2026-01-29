"""
Trust Backend Nuclei Scanner Service
Async wrapper for Nuclei security scanner
Based on vibe_security_scanner_fixed.py
"""

import asyncio
import json
import logging
import os
from datetime import datetime
from pathlib import Path
from typing import Optional, Callable

from app.config import get_settings
from app.models.schemas import ScanMode, ScanStatus

# Setup logging
logger = logging.getLogger(__name__)


async def diagnose_nuclei_environment() -> dict:
    """
    Diagnose Nuclei environment - call this for troubleshooting
    Returns diagnostic information about Nuclei setup
    """
    diagnostics = {
        "nuclei_version": None,
        "templates_count": 0,
        "templates_dir_exists": False,
        "network_test": False,
        "errors": []
    }

    env = os.environ.copy()
    env.update({"HOME": "/root", "NUCLEI_NO_COLOR": "1"})

    try:
        # Check Nuclei version
        proc = await asyncio.create_subprocess_exec(
            "nuclei", "-version",
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
            env=env
        )
        stdout, stderr = await proc.communicate()
        version_output = (stdout or stderr).decode('utf-8', errors='ignore').strip()
        diagnostics["nuclei_version"] = version_output
        print(f"[Diagnostics] Nuclei version: {version_output}")

        # Check templates count
        proc = await asyncio.create_subprocess_exec(
            "nuclei", "-tl",
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
            env=env
        )
        stdout, stderr = await proc.communicate()
        templates = stdout.decode('utf-8', errors='ignore').strip().split('\n')
        diagnostics["templates_count"] = len([t for t in templates if t.strip()])
        print(f"[Diagnostics] Templates count: {diagnostics['templates_count']}")

        # Check templates directory
        templates_dir = Path("/root/nuclei-templates")
        diagnostics["templates_dir_exists"] = templates_dir.exists()
        if templates_dir.exists():
            subdirs = [d.name for d in templates_dir.iterdir() if d.is_dir()][:10]
            print(f"[Diagnostics] Templates subdirs: {subdirs}")

        # Network test with curl
        proc = await asyncio.create_subprocess_exec(
            "wget", "-q", "--spider", "--timeout=5", "http://testphp.vulnweb.com",
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE
        )
        await proc.communicate()
        diagnostics["network_test"] = proc.returncode == 0
        print(f"[Diagnostics] Network test: {diagnostics['network_test']}")

    except Exception as e:
        diagnostics["errors"].append(str(e))
        print(f"[Diagnostics] Error: {e}")

    return diagnostics


class NucleiScanner:
    """Async Nuclei security scanner service"""

    # Severity levels
    ALL_SEVERITIES = ["info", "low", "medium", "high", "critical"]

    # Scan mode configurations
    SCAN_CONFIGS = {
        ScanMode.TECH: {
            "severity": ["info", "low", "medium", "high", "critical"],
            "tags": ["tech"],
            "timeout": 120,
        },
        ScanMode.QUICK: {
            "severity": ["info", "low", "medium", "high", "critical"],
            "tags": None,  # Run all HTTP templates for better coverage
            "timeout": 180,
        },
        ScanMode.FULL: {
            "severity": ["info", "low", "medium", "high", "critical"],
            "tags": None,  # All templates
            "timeout": 600,
        },
        ScanMode.CRITICAL: {
            "severity": ["high", "critical"],
            "tags": None,
            "timeout": 300,
        },
    }

    def __init__(self, target_url: str, scan_id: str):
        self.target_url = target_url
        self.scan_id = scan_id
        self.settings = get_settings()
        self.output_dir = Path(self.settings.scan_output_dir)
        self.output_dir.mkdir(exist_ok=True)
        self.timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        self._progress = 0
        self._current_stage = "initializing"
        self._findings: list[dict] = []

    @property
    def progress(self) -> int:
        return self._progress

    @property
    def current_stage(self) -> str:
        return self._current_stage

    @property
    def findings(self) -> list[dict]:
        return self._findings

    async def run_scan(
        self,
        mode: ScanMode = ScanMode.QUICK,
        on_progress: Optional[Callable[[int, str], None]] = None
    ) -> list[dict]:
        """
        Run Nuclei scan asynchronously

        Args:
            mode: Scan mode (tech, quick, full, critical)
            on_progress: Optional callback for progress updates

        Returns:
            List of vulnerability findings
        """
        config = self.SCAN_CONFIGS[mode]
        output_file = self.output_dir / f"scan_{self.scan_id}_{self.timestamp}.jsonl"

        # Build command
        cmd = self._build_command(
            severity=config["severity"],
            tags=config["tags"],
            output_file=str(output_file)
        )

        self._current_stage = "scanning"
        self._progress = 5

        if on_progress:
            on_progress(self._progress, self._current_stage)

        try:
            # Log the command being executed
            print(f"[NucleiScanner] Executing command: {' '.join(cmd)}")
            logger.info(f"Executing Nuclei command: {' '.join(cmd)}")

            # Set environment variables for Nuclei to work in non-interactive mode
            env = os.environ.copy()
            env.update({
                "NUCLEI_NO_COLOR": "1",
                "NO_COLOR": "1",
                "HOME": "/root",
                "TERM": "dumb",  # Force non-interactive terminal
            })

            # Run Nuclei asynchronously with communicate() to avoid buffer deadlock
            process = await asyncio.create_subprocess_exec(
                *cmd,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
                env=env,
            )

            # Use communicate() with timeout to avoid deadlock
            timeout = config["timeout"]
            try:
                stdout_data, stderr_data = await asyncio.wait_for(
                    process.communicate(),
                    timeout=timeout
                )
            except asyncio.TimeoutError:
                logger.warning(f"Scan timeout after {timeout}s, killing process")
                process.kill()
                stdout_data, stderr_data = await process.communicate()

            # Log output for debugging
            if stdout_data:
                output_text = stdout_data.decode('utf-8', errors='ignore')
                print(f"[NucleiScanner] Nuclei stdout:\n{output_text[:3000]}")
                logger.info(f"Nuclei output:\n{output_text[:2000]}")

            if stderr_data:
                stderr_text = stderr_data.decode('utf-8', errors='ignore')
                print(f"[NucleiScanner] Nuclei stderr:\n{stderr_text[:3000]}")
                logger.warning(f"Nuclei stderr:\n{stderr_text[:2000]}")

            logger.info(f"Nuclei process return code: {process.returncode}")

            self._current_stage = "parsing"
            self._progress = 92

            if on_progress:
                on_progress(self._progress, self._current_stage)

            # Parse results
            logger.info(f"Checking output file: {output_file}")
            print(f"[NucleiScanner] Checking output file: {output_file}")

            # List all files in output directory for debugging
            if self.output_dir.exists():
                files_in_dir = list(self.output_dir.iterdir())
                print(f"[NucleiScanner] Files in output dir: {files_in_dir}")

            if output_file.exists():
                file_size = output_file.stat().st_size
                print(f"[NucleiScanner] Output file exists, size: {file_size} bytes")
                logger.info(f"Output file exists, size: {file_size} bytes")
                if file_size > 0:
                    self._findings = self._parse_results(output_file)
                    print(f"[NucleiScanner] Parsed {len(self._findings)} findings")
                    logger.info(f"Parsed {len(self._findings)} findings")
            else:
                print(f"[NucleiScanner] Output file does not exist: {output_file}")
                logger.warning(f"Output file does not exist: {output_file}")

            self._current_stage = "complete"
            self._progress = 100

            if on_progress:
                on_progress(self._progress, self._current_stage)

            return self._findings

        except FileNotFoundError:
            raise Exception("Nuclei is not installed. Please install nuclei first.")
        except Exception as e:
            raise Exception(f"Scan failed: {str(e)}")

    def _build_command(
        self,
        severity: list[str],
        tags: Optional[list[str]],
        output_file: str
    ) -> list[str]:
        """Build Nuclei command line arguments"""
        # Use http/ templates directory for web scanning
        templates_dir = self.settings.nuclei_templates_dir or "/root/nuclei-templates"
        http_templates = f"{templates_dir}/http"

        cmd = [
            "nuclei",
            "-u", self.target_url,
            "-t", http_templates,  # Use HTTP templates only
            "-severity", ",".join(severity),
            "-jsonl",  # JSON Lines output
            "-o", output_file,  # Output file
            "-timeout", "10",
            "-rl", str(self.settings.nuclei_rate_limit),
            "-bs", "25",
            "-c", str(self.settings.nuclei_concurrency),
            "-nc",  # No color
            "-stats",  # Show progress stats
        ]

        if tags:
            cmd.extend(["-tags", ",".join(tags)])

        return cmd

    def _parse_results(self, output_file: Path) -> list[dict]:
        """Parse JSONL results from Nuclei"""
        findings = []

        try:
            with open(output_file, "r") as f:
                for line in f:
                    line = line.strip()
                    if not line:
                        continue

                    try:
                        data = json.loads(line)
                        finding = {
                            "template_id": data.get("template-id", "unknown"),
                            "name": data.get("info", {}).get("name", "unknown"),
                            "severity": data.get("info", {}).get("severity", "unknown"),
                            "matched_at": data.get("matched-at", ""),
                            "extracted_results": data.get("extracted-results", []),
                            # Additional fields from Nuclei output
                            "host": data.get("host", ""),
                            "type": data.get("type", ""),
                            "matcher_name": data.get("matcher-name", ""),
                            "description": data.get("info", {}).get("description", ""),
                            "reference": data.get("info", {}).get("reference", []),
                            "tags": data.get("info", {}).get("tags", []),
                        }
                        findings.append(finding)
                    except json.JSONDecodeError:
                        continue

        except Exception as e:
            print(f"Error parsing results: {e}")

        return findings


# High-risk info templates that should affect score
# These are "info" severity but indicate real security concerns
HIGH_RISK_INFO_TEMPLATES = [
    # EOL (End of Life) versions - no security updates
    "php-eol", "nginx-eol", "apache-eol", "nodejs-eol", "python-eol",
    "mysql-eol", "postgresql-eol", "mongodb-eol", "redis-eol",
    "windows-eol", "ubuntu-eol", "centos-eol", "debian-eol",
    # Missing security headers
    "http-missing-security-headers",
    "strict-transport-security",
    "content-security-policy",
    "x-frame-options",
    "x-content-type-options",
    "x-xss-protection",
    "permissions-policy",
    # Sensitive information exposure
    "idea-folder-exposure",
    "git-config",
    "git-config-exposure",
    "ds-store-file",
    "env-file",
    "htaccess-config",
    "docker-compose-config",
    "kubernetes-config",
    # Server information disclosure
    "server-status",
    "server-info",
    "phpinfo",
]


def calculate_score(vulnerabilities: list[dict]) -> tuple[int, str]:
    """
    Calculate security score based on vulnerabilities

    Scoring:
    - Start: 100 points
    - Critical: -25 (max -50)
    - High: -15 (max -30)
    - Medium: -5 (max -15)
    - Low: -2 (max -6)
    - High-risk Info: -1 each (no cap - EOL versions, missing headers are real risks)
    - Regular Info: -0

    Grades:
    - A: 90-100
    - B+: 80-89
    - B: 70-79
    - B-: 60-69
    - C: 50-59
    - D: 40-49
    - F: 0-39
    """
    score = 100

    # Count by severity
    severity_counts = {
        "critical": 0,
        "high": 0,
        "medium": 0,
        "low": 0,
        "info": 0,
    }

    for vuln in vulnerabilities:
        severity = vuln.get("severity", "info").lower()
        if severity in severity_counts:
            severity_counts[severity] += 1

        # High-risk info vulnerabilities: deduct immediately (no cap per Option B)
        if severity == "info":
            template_id = vuln.get("template_id", "").lower()
            if any(t in template_id for t in HIGH_RISK_INFO_TEMPLATES):
                score -= 1

    # Apply deductions with caps for critical/high/medium/low
    score -= min(severity_counts["critical"] * 25, 50)
    score -= min(severity_counts["high"] * 15, 30)
    score -= min(severity_counts["medium"] * 5, 15)
    score -= min(severity_counts["low"] * 2, 6)

    # Ensure score doesn't go below 0
    score = max(score, 0)

    # Calculate grade
    if score >= 90:
        grade = "A"
    elif score >= 80:
        grade = "B+"
    elif score >= 70:
        grade = "B"
    elif score >= 60:
        grade = "B-"
    elif score >= 50:
        grade = "C"
    elif score >= 40:
        grade = "D"
    else:
        grade = "F"

    return score, grade
