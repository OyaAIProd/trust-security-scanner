"""
Trust Backend Supabase Client
Database operations for scans, vulnerabilities, and AI cache
"""

import asyncio
from datetime import datetime, timezone
from typing import Optional
from supabase import create_client, Client

from app.config import get_settings
from app.models.schemas import (
    ScanCreate,
    VulnerabilityCreate,
    VulnerabilitySummary,
    ScanStatus,
    RepoScanCreate,
    RepoVulnerabilitySummary,
)


class SupabaseService:
    """Service for Supabase database operations"""

    def __init__(self):
        settings = get_settings()
        self.client: Client = create_client(
            settings.supabase_url,
            settings.supabase_service_role_key
        )

    # ==================== USERS ====================

    async def get_user(self, user_id: str) -> Optional[dict]:
        """Get user profile from public.users"""
        result = await asyncio.to_thread(
            lambda: self.client.table("users").select("*").eq("id", user_id).execute()
        )
        if result.data:
            return result.data[0]
        return None

    async def update_user(self, user_id: str, data: dict) -> dict:
        """Update user profile"""
        result = await asyncio.to_thread(
            lambda: self.client.table("users").update(data).eq("id", user_id).execute()
        )
        if result.data:
            return result.data[0]
        raise Exception(f"Failed to update user {user_id}")

    # ==================== SUBSCRIPTIONS ====================

    async def get_subscription_by_user(self, user_id: str) -> Optional[dict]:
        """Get subscription by user_id"""
        result = await asyncio.to_thread(
            lambda: self.client.table("subscriptions").select("*").eq("user_id", user_id).execute()
        )
        if result.data:
            return result.data[0]
        return None

    async def upsert_subscription(self, data: dict) -> dict:
        """Create or update subscription"""
        data["updated_at"] = datetime.utcnow().isoformat()
        result = await asyncio.to_thread(
            lambda: self.client.table("subscriptions").upsert(data).execute()
        )
        if result.data:
            return result.data[0]
        raise Exception("Failed to upsert subscription")

    # ==================== SCANS ====================

    async def create_scan(self, scan_data: ScanCreate, user_id: str | None = None) -> dict:
        """Create a new scan record"""
        result = await asyncio.to_thread(
            lambda: self.client.table("scans").insert({
                "target_url": scan_data.target_url,
                "scan_mode": scan_data.scan_mode,
                "status": scan_data.status,
                "user_id": user_id,
                "created_at": datetime.utcnow().isoformat(),
            }).execute()
        )

        if result.data:
            return result.data[0]
        raise Exception("Failed to create scan")

    async def get_scan(self, scan_id: str) -> Optional[dict]:
        """Get a scan by ID"""
        result = await asyncio.to_thread(
            lambda: self.client.table("scans").select("*").eq("id", scan_id).execute()
        )

        if result.data:
            return result.data[0]
        return None

    async def get_user_scans(self, user_id: str, limit: int = 50) -> list[dict]:
        """Get completed scans for a user, newest first."""
        result = await asyncio.to_thread(
            lambda: self.client.table("scans")
                .select("id,target_url,score,grade,status,created_at,completed_at,started_at")
                .eq("user_id", user_id)
                .eq("status", "completed")
                .order("created_at", desc=True)
                .limit(limit)
                .execute()
        )
        return result.data or []

    async def update_scan_status(
        self,
        scan_id: str,
        status: ScanStatus,
        **kwargs
    ) -> dict:
        """Update scan status and optional fields"""
        update_data = {"status": status.value}

        if "score" in kwargs:
            update_data["score"] = kwargs["score"]
        if "grade" in kwargs:
            update_data["grade"] = kwargs["grade"]
        if "summary" in kwargs:
            update_data["summary"] = kwargs["summary"]
        if "started_at" in kwargs:
            update_data["started_at"] = kwargs["started_at"]
        if "completed_at" in kwargs:
            update_data["completed_at"] = kwargs["completed_at"]
        if "error_message" in kwargs:
            update_data["error_message"] = kwargs["error_message"]

        result = await asyncio.to_thread(
            lambda: self.client.table("scans").update(update_data).eq("id", scan_id).execute()
        )

        if result.data:
            return result.data[0]
        raise Exception(f"Failed to update scan {scan_id}")

    async def get_recent_scans(
        self,
        limit: int = 20,
        cursor_created_at: str | None = None,
        cursor_id: str | None = None,
    ) -> list[dict]:
        """Get recent completed scans with optional cursor-based pagination."""
        def _query():
            q = (
                self.client.table("scans")
                .select("id, target_url, score, grade, summary, scan_mode, created_at, completed_at")
                .eq("status", "completed")
            )
            if cursor_created_at and cursor_id:
                # Rows older than cursor (created_at DESC ordering)
                q = q.or_(
                    f"created_at.lt.{cursor_created_at},"
                    f"and(created_at.eq.{cursor_created_at},id.lt.{cursor_id})"
                )
            return q.order("created_at", desc=True).order("id", desc=True).limit(limit).execute()

        result = await asyncio.to_thread(_query)
        return result.data or []

    async def get_scans_by_status(self, status: str) -> list[dict]:
        """Get all scans with a given status"""
        result = await asyncio.to_thread(
            lambda: self.client.table("scans").select("*").eq("status", status).execute()
        )
        return result.data or []

    # ==================== VULNERABILITIES ====================

    async def create_vulnerability(self, vuln_data: VulnerabilityCreate) -> dict:
        """Create a new vulnerability record"""
        result = await asyncio.to_thread(
            lambda: self.client.table("vulnerabilities").insert({
                "scan_id": vuln_data.scan_id,
                "template_id": vuln_data.template_id,
                "name": vuln_data.name,
                "severity": vuln_data.severity,
                "matched_at": vuln_data.matched_at,
                "extracted_results": vuln_data.extracted_results,
                "ai_analyzed": False,
                "created_at": datetime.utcnow().isoformat(),
            }).execute()
        )

        if result.data:
            return result.data[0]
        raise Exception("Failed to create vulnerability")

    async def create_vulnerabilities_batch(
        self,
        scan_id: str,
        vulnerabilities: list[dict]
    ) -> list[dict]:
        """Create multiple vulnerability records"""
        if not vulnerabilities:
            return []

        records = [
            {
                "scan_id": scan_id,
                "template_id": v.get("template_id", "unknown"),
                "name": v.get("name", "unknown"),
                "severity": v.get("severity", "info"),
                "matched_at": v.get("matched_at", ""),
                "extracted_results": {
                    "data": v.get("extracted_results", []),
                    "matched_locations": v.get("matched_locations", []),
                },
                "ai_analyzed": False,
                "created_at": datetime.utcnow().isoformat(),
            }
            for v in vulnerabilities
        ]

        result = await asyncio.to_thread(
            lambda: self.client.table("vulnerabilities").insert(records).execute()
        )

        if result.data:
            return result.data
        return []

    async def get_vulnerabilities_by_scan(self, scan_id: str) -> list[dict]:
        """Get all vulnerabilities for a scan"""
        result = await asyncio.to_thread(
            lambda: self.client.table("vulnerabilities")
            .select("*")
            .eq("scan_id", scan_id)
            .order("severity", desc=False)
            .execute()
        )

        return result.data or []

    async def get_vulnerabilities_by_ids(self, vuln_ids: list[str]) -> list[dict]:
        """Get specific vulnerabilities by IDs"""
        result = await asyncio.to_thread(
            lambda: self.client.table("vulnerabilities")
            .select("*")
            .in_("id", vuln_ids)
            .execute()
        )

        return result.data or []

    async def update_vulnerability_analysis(
        self,
        vuln_id: str,
        analysis: dict
    ) -> dict:
        """Update vulnerability with AI analysis"""
        update_data = {
            "ai_analyzed": True,
            "category": analysis.get("category"),
            "description": analysis.get("description"),
            "impact": analysis.get("impact"),
            "before_code": analysis.get("before_code"),
            "after_code": analysis.get("after_code"),
            "fix_steps": analysis.get("fix_steps", []),
            "fix_complexity": analysis.get("fix_complexity"),
            "reference_urls": analysis.get("references", []),
        }

        result = await asyncio.to_thread(
            lambda: self.client.table("vulnerabilities")
            .update(update_data)
            .eq("id", vuln_id)
            .execute()
        )

        if result.data:
            return result.data[0]
        raise Exception(f"Failed to update vulnerability {vuln_id}")

    async def mark_vulnerability_fixed(self, vuln_id: str, is_fixed: bool = True) -> dict:
        """Mark a vulnerability as fixed or unfixed"""
        result = await asyncio.to_thread(
            lambda: self.client.table("vulnerabilities")
            .update({"is_fixed": is_fixed})
            .eq("id", vuln_id)
            .execute()
        )
        if result.data:
            return result.data[0]
        raise Exception(f"Failed to update vulnerability {vuln_id}")

    # ==================== AI CACHE ====================

    async def get_cached_analysis(self, template_id: str) -> Optional[dict]:
        """Get cached AI analysis for a template"""
        result = await asyncio.to_thread(
            lambda: self.client.table("ai_cache")
            .select("*")
            .eq("template_id", template_id)
            .execute()
        )

        if result.data:
            # Update usage stats
            cache_entry = result.data[0]
            await asyncio.to_thread(
                lambda: self.client.table("ai_cache").update({
                    "usage_count": cache_entry["usage_count"] + 1,
                    "last_used_at": datetime.utcnow().isoformat(),
                }).eq("template_id", template_id).execute()
            )

            return cache_entry.get("cached_response")
        return None

    async def save_cached_analysis(self, template_id: str, analysis: dict) -> dict:
        """Save AI analysis to cache"""
        result = await asyncio.to_thread(
            lambda: self.client.table("ai_cache").upsert({
                "template_id": template_id,
                "cached_response": analysis,
                "usage_count": 1,
                "created_at": datetime.utcnow().isoformat(),
                "last_used_at": datetime.utcnow().isoformat(),
            }).execute()
        )

        if result.data:
            return result.data[0]
        raise Exception(f"Failed to cache analysis for {template_id}")

    async def cleanup_expired_cache(self, days: int = 30) -> int:
        """Delete cached AI analyses older than specified days"""
        from datetime import timedelta
        cutoff = (datetime.utcnow() - timedelta(days=days)).isoformat()

        result = await asyncio.to_thread(
            lambda: self.client.table("ai_cache")
            .delete()
            .lt("last_used_at", cutoff)
            .execute()
        )

        deleted_count = len(result.data) if result.data else 0
        return deleted_count

    # ==================== TRUST BADGES ====================

    async def create_trust_badge(self, scan_id: str, badge_url: str, embed_code: str) -> dict:
        """Create a trust badge for a scan"""
        result = await asyncio.to_thread(
            lambda: self.client.table("trust_badges").insert({
                "scan_id": scan_id,
                "badge_url": badge_url,
                "embed_code": embed_code,
                "issued_at": datetime.utcnow().isoformat(),
            }).execute()
        )

        if result.data:
            return result.data[0]
        raise Exception("Failed to create trust badge")

    async def get_trust_badge(self, scan_id: str) -> Optional[dict]:
        """Get trust badge for a scan"""
        result = await asyncio.to_thread(
            lambda: self.client.table("trust_badges")
            .select("*")
            .eq("scan_id", scan_id)
            .execute()
        )

        if result.data:
            return result.data[0]
        return None

    # ==================== SCHEDULED SCANS ====================

    async def create_scheduled_scan(self, data: dict) -> dict:
        """Create a new scheduled scan"""
        result = await asyncio.to_thread(
            lambda: self.client.table("scheduled_scans").insert({
                "target_url": data["target_url"],
                "cron_expression": data.get("cron_expression", "0 * * * *"),
                "notification_email": data.get("notification_email"),
                "slack_webhook_url": data.get("slack_webhook_url"),
                "next_run_at": data.get("next_run_at"),
                "enabled": True,
                "created_at": datetime.utcnow().isoformat(),
            }).execute()
        )

        if result.data:
            return result.data[0]
        raise Exception("Failed to create scheduled scan")

    async def get_scheduled_scans(self) -> list[dict]:
        """Get all scheduled scans"""
        result = await asyncio.to_thread(
            lambda: self.client.table("scheduled_scans")
            .select("*")
            .order("created_at", desc=True)
            .execute()
        )
        return result.data or []

    async def delete_scheduled_scan(self, schedule_id: str) -> bool:
        """Delete a scheduled scan"""
        result = await asyncio.to_thread(
            lambda: self.client.table("scheduled_scans")
            .delete()
            .eq("id", schedule_id)
            .execute()
        )
        return bool(result.data)

    async def get_due_schedules(self) -> list[dict]:
        """Get schedules that are due to run (next_run_at <= now and enabled)"""
        now = datetime.utcnow().isoformat()
        result = await asyncio.to_thread(
            lambda: self.client.table("scheduled_scans")
            .select("*")
            .eq("enabled", True)
            .lte("next_run_at", now)
            .execute()
        )
        return result.data or []

    async def update_scheduled_scan(self, schedule_id: str, data: dict) -> dict:
        """Update a scheduled scan record"""
        result = await asyncio.to_thread(
            lambda: self.client.table("scheduled_scans")
            .update(data)
            .eq("id", schedule_id)
            .execute()
        )
        if result.data:
            return result.data[0]
        raise Exception(f"Failed to update scheduled scan {schedule_id}")

    # ==================== BENCHMARK ====================

    async def get_benchmark_stats(self) -> dict:
        """Get benchmark statistics from all completed scans with scores"""
        result = await asyncio.to_thread(
            lambda: self.client.table("scans")
            .select("score")
            .eq("status", "completed")
            .not_.is_("score", "null")
            .execute()
        )
        scores = [row["score"] for row in (result.data or []) if row.get("score") is not None]

        if not scores:
            return {
                "total_scans": 0,
                "avg_score": 0.0,
                "median_score": 0.0,
                "scores": [],
            }

        scores.sort()
        total = len(scores)
        avg_score = sum(scores) / total
        median_score = (
            scores[total // 2]
            if total % 2 == 1
            else (scores[total // 2 - 1] + scores[total // 2]) / 2
        )

        return {
            "total_scans": total,
            "avg_score": round(avg_score, 1),
            "median_score": round(median_score, 1),
            "scores": scores,
        }

    def get_score_percentile(self, scores: list[int], target_score: int) -> float:
        """Calculate percentile rank: percentage of scans scoring BELOW the target"""
        if not scores:
            return 0.0
        count_below = sum(1 for s in scores if s < target_score)
        return round((count_below / len(scores)) * 100, 1)

    async def get_community_stats(self) -> dict:
        """Get community-level aggregate stats for landing page."""
        def _url_count():
            return self.client.table("scans").select("id", count="exact").eq("status", "completed").execute()

        def _repo_count():
            return self.client.table("repo_scans").select("id", count="exact").eq("status", "completed").execute()

        def _avg_grade():
            return (
                self.client.table("scans")
                .select("grade")
                .eq("status", "completed")
                .not_.is_("grade", "null")
                .execute()
            )

        url_res, repo_res, grade_res = await asyncio.gather(
            asyncio.to_thread(_url_count),
            asyncio.to_thread(_repo_count),
            asyncio.to_thread(_avg_grade),
        )

        total_url = url_res.count or 0
        total_repo = repo_res.count or 0

        # Calculate most common grade
        grades = [r["grade"] for r in (grade_res.data or []) if r.get("grade")]
        avg_grade = None
        if grades:
            from collections import Counter
            avg_grade = Counter(grades).most_common(1)[0][0]

        return {
            "total_url_scans": total_url,
            "total_repo_scans": total_repo,
            "total_scans": total_url + total_repo,
            "avg_grade": avg_grade,
        }

    # ==================== REPO SCANS ====================

    async def create_repo_scan(self, scan_data: RepoScanCreate, user_id: str | None = None) -> dict:
        """Create a new repo scan record"""
        result = await asyncio.to_thread(
            lambda: self.client.table("repo_scans").insert({
                "repo_url": scan_data.repo_url,
                "repo_name": scan_data.repo_name,
                "branch": scan_data.branch,
                "scan_type": scan_data.scan_type,
                "status": scan_data.status,
                "user_id": user_id,
                "created_at": datetime.utcnow().isoformat(),
            }).execute()
        )

        if result.data:
            return result.data[0]
        raise Exception("Failed to create repo scan")

    async def get_repo_scan(self, scan_id: str) -> Optional[dict]:
        """Get a repo scan by ID"""
        result = await asyncio.to_thread(
            lambda: self.client.table("repo_scans").select("*").eq("id", scan_id).execute()
        )

        if result.data:
            return result.data[0]
        return None

    async def get_user_repo_scans(self, user_id: str, limit: int = 50) -> list[dict]:
        """Get completed repo scans for a user, newest first."""
        result = await asyncio.to_thread(
            lambda: self.client.table("repo_scans")
                .select("id,repo_url,repo_name,branch,score,grade,status,created_at,completed_at,started_at")
                .eq("user_id", user_id)
                .eq("status", "completed")
                .order("created_at", desc=True)
                .limit(limit)
                .execute()
        )
        return result.data or []

    async def update_repo_scan_status(
        self,
        scan_id: str,
        status: ScanStatus,
        **kwargs
    ) -> dict:
        """Update repo scan status and optional fields"""
        update_data = {"status": status.value}

        for field in ("score", "grade", "summary", "started_at", "completed_at",
                       "error_message", "files_scanned", "commit_hash", "branch",
                       "score_breakdown"):
            if field in kwargs:
                update_data[field] = kwargs[field]

        result = await asyncio.to_thread(
            lambda: self.client.table("repo_scans").update(update_data).eq("id", scan_id).execute()
        )

        if result.data:
            return result.data[0]
        raise Exception(f"Failed to update repo scan {scan_id}")

    async def create_repo_vulnerabilities_batch(
        self,
        repo_scan_id: str,
        vulnerabilities: list[dict]
    ) -> list[dict]:
        """Create multiple repo vulnerability records.

        Note: file_content and file_language keys (added by Phase 1 enrichment)
        are intentionally excluded — only the fields listed below are persisted.
        """
        if not vulnerabilities:
            return []

        records = [
            {
                "repo_scan_id": repo_scan_id,
                "vuln_type": v.get("vuln_type", "sast"),
                "name": v.get("name", "unknown"),
                "severity": v.get("severity", "info"),
                "file_path": v.get("file_path"),
                "line_number": v.get("line_number"),
                "code_snippet": v.get("code_snippet"),
                "description": v.get("description"),
                "fix_suggestion": v.get("fix_suggestion"),
                "package_name": v.get("package_name"),
                "installed_version": v.get("installed_version"),
                "fixed_version": v.get("fixed_version"),
                "cve_id": v.get("cve_id"),
                "pattern_id": v.get("pattern_id"),
                "matched_locations": v.get("matched_locations"),
                "location_count": v.get("location_count", 1),
                "ai_analyzed": False,
                "is_fixed": False,
                "created_at": datetime.utcnow().isoformat(),
            }
            for v in vulnerabilities
        ]

        result = await asyncio.to_thread(
            lambda: self.client.table("repo_vulnerabilities").insert(records).execute()
        )

        if result.data:
            return result.data
        return []

    async def get_repo_vulnerabilities_by_ids(self, vuln_ids: list[str]) -> list[dict]:
        """Get specific repo vulnerabilities by IDs"""
        result = await asyncio.to_thread(
            lambda: self.client.table("repo_vulnerabilities")
            .select("*")
            .in_("id", vuln_ids)
            .execute()
        )
        return result.data or []

    async def get_repo_vulnerabilities_by_scan(self, repo_scan_id: str) -> list[dict]:
        """Get all vulnerabilities for a repo scan"""
        result = await asyncio.to_thread(
            lambda: self.client.table("repo_vulnerabilities")
            .select("*")
            .eq("repo_scan_id", repo_scan_id)
            .order("severity", desc=False)
            .execute()
        )

        return result.data or []

    async def update_repo_vulnerability_analysis(self, vuln_id: str, analysis: dict) -> dict:
        """Update repo vulnerability with AI analysis results.

        Stores structured AI output in dedicated columns for proper frontend rendering.
        """
        # Build enhanced description with impact
        desc_parts = []
        if analysis.get("description"):
            desc_parts.append(analysis["description"])
        if analysis.get("impact"):
            desc_parts.append(f"Impact: {analysis['impact']}")
        enhanced_description = " ".join(desc_parts) if desc_parts else None

        # Build a plain-text fix_suggestion as fallback summary
        fix_summary = analysis.get("fix_suggestion", "")
        if not fix_summary and analysis.get("fix_steps"):
            fix_summary = "; ".join(analysis["fix_steps"][:3])

        update_data = {
            "ai_analyzed": True,
            "description": enhanced_description,
            "fix_suggestion": fix_summary,
            "before_code": analysis.get("before_code"),
            "after_code": analysis.get("after_code"),
            "fix_steps": analysis.get("fix_steps"),
        }

        result = await asyncio.to_thread(
            lambda: self.client.table("repo_vulnerabilities")
            .update(update_data)
            .eq("id", vuln_id)
            .execute()
        )
        if result.data:
            return result.data[0]
        raise Exception(f"Failed to update repo vulnerability {vuln_id}")

    async def mark_repo_vulnerability_fixed(self, vuln_id: str, is_fixed: bool = True) -> dict:
        """Mark a repo vulnerability as fixed or unfixed"""
        result = await asyncio.to_thread(
            lambda: self.client.table("repo_vulnerabilities")
            .update({"is_fixed": is_fixed})
            .eq("id", vuln_id)
            .execute()
        )
        if result.data:
            return result.data[0]
        raise Exception(f"Failed to update repo vulnerability {vuln_id}")

    async def get_recent_repo_scans(
        self,
        limit: int = 20,
        cursor_created_at: str | None = None,
        cursor_id: str | None = None,
    ) -> list[dict]:
        """Get recent completed repo scans with optional cursor-based pagination."""
        def _query():
            q = (
                self.client.table("repo_scans")
                .select("id, repo_url, repo_name, score, grade, summary, scan_type, created_at, completed_at")
                .eq("status", "completed")
            )
            if cursor_created_at and cursor_id:
                q = q.or_(
                    f"created_at.lt.{cursor_created_at},"
                    f"and(created_at.eq.{cursor_created_at},id.lt.{cursor_id})"
                )
            return q.order("created_at", desc=True).order("id", desc=True).limit(limit).execute()

        result = await asyncio.to_thread(_query)
        return result.data or []

    # ==================== GITHUB CONNECTIONS ====================

    async def get_github_connection(self, user_id: str) -> Optional[dict]:
        """Get GitHub connection for a user."""
        result = await asyncio.to_thread(
            lambda: self.client.table("github_connections")
            .select("id, github_username, github_avatar_url, scopes, created_at")
            .eq("user_id", user_id)
            .maybe_single()
            .execute()
        )
        return result.data

    async def upsert_github_connection(
        self, user_id: str, access_token: str,
        username: str = None, avatar_url: str = None, scopes: str = ""
    ) -> dict:
        """Create or update GitHub connection."""
        data = {
            "user_id": user_id,
            "github_access_token": access_token,
            "github_username": username,
            "github_avatar_url": avatar_url,
            "scopes": scopes,
            "updated_at": "now()",
        }
        result = await asyncio.to_thread(
            lambda: self.client.table("github_connections")
            .upsert(data, on_conflict="user_id")
            .execute()
        )
        return result.data[0] if result.data else {}

    async def get_github_access_token(self, user_id: str) -> Optional[str]:
        """Get raw GitHub access token for API calls."""
        result = await asyncio.to_thread(
            lambda: self.client.table("github_connections")
            .select("github_access_token")
            .eq("user_id", user_id)
            .maybe_single()
            .execute()
        )
        if result.data:
            return result.data["github_access_token"]
        return None

    async def delete_github_connection(self, user_id: str) -> bool:
        """Remove GitHub connection."""
        await asyncio.to_thread(
            lambda: self.client.table("github_connections")
            .delete()
            .eq("user_id", user_id)
            .execute()
        )
        return True

    # ==================== NOTIFICATION SETTINGS ====================

    async def get_notification_settings(self, user_id: str) -> dict:
        """Get user's notification preferences."""
        result = await asyncio.to_thread(
            lambda: self.client.table("users")
            .select("digest_enabled, digest_email, digest_frequency")
            .eq("id", user_id)
            .execute()
        )
        if result.data:
            return result.data[0]
        return {"digest_enabled": False, "digest_email": None, "digest_frequency": "weekly"}

    async def update_notification_settings(self, user_id: str, settings: dict) -> dict:
        """Update user's notification preferences."""
        allowed = {"digest_enabled", "digest_email", "digest_frequency"}
        update_data = {k: v for k, v in settings.items() if k in allowed}
        update_data["updated_at"] = datetime.utcnow().isoformat()
        result = await asyncio.to_thread(
            lambda: self.client.table("users")
            .update(update_data)
            .eq("id", user_id)
            .execute()
        )
        if result.data:
            return result.data[0]
        raise Exception(f"Failed to update notification settings for {user_id}")

    async def get_digest_enabled_users(self) -> list[dict]:
        """Get all users with digest enabled."""
        result = await asyncio.to_thread(
            lambda: self.client.table("users")
            .select("id, digest_email, digest_frequency")
            .eq("digest_enabled", True)
            .not_.is_("digest_email", "null")
            .execute()
        )
        return result.data or []

    # ==================== PUSH SUBSCRIPTIONS ====================

    async def save_push_subscription(
        self,
        user_id: str | None,
        endpoint: str,
        p256dh: str,
        auth_key: str,
    ) -> dict:
        """Upsert a Web Push subscription by endpoint.

        If the endpoint already exists, update keys, user_id, and updated_at.
        user_id can be None for anonymous (non-logged-in) subscriptions.
        """
        data = {
            "endpoint": endpoint,
            "p256dh": p256dh,
            "auth_key": auth_key,
            "user_id": user_id,
            "updated_at": datetime.utcnow().isoformat(),
        }
        result = await asyncio.to_thread(
            lambda: self.client.table("push_subscriptions")
            .upsert(data, on_conflict="endpoint")
            .execute()
        )
        if result.data:
            return result.data[0]
        raise Exception("Failed to save push subscription")

    async def delete_push_subscription(self, endpoint: str) -> bool:
        """Delete a push subscription by endpoint."""
        result = await asyncio.to_thread(
            lambda: self.client.table("push_subscriptions")
            .delete()
            .eq("endpoint", endpoint)
            .execute()
        )
        return bool(result.data)

    async def get_push_subscriptions(self, user_id: str | None) -> list[dict]:
        """Get all push subscriptions for a user.

        If user_id is provided, fetches subscriptions linked to that user.
        If user_id is None, fetches anonymous (unlinked) subscriptions.

        Returns list of dicts with endpoint, p256dh, auth_key.
        """
        if user_id:
            result = await asyncio.to_thread(
                lambda: self.client.table("push_subscriptions")
                .select("endpoint, p256dh, auth_key")
                .eq("user_id", user_id)
                .execute()
            )
        else:
            result = await asyncio.to_thread(
                lambda: self.client.table("push_subscriptions")
                .select("endpoint, p256dh, auth_key")
                .is_("user_id", "null")
                .execute()
            )
        return result.data or []

    async def get_push_subscription_by_endpoint(self, endpoint: str) -> dict | None:
        """Get a single push subscription by endpoint."""
        result = await asyncio.to_thread(
            lambda: self.client.table("push_subscriptions")
            .select("endpoint, p256dh, auth_key, user_id")
            .eq("endpoint", endpoint)
            .maybe_single()
            .execute()
        )
        return result.data

    # ==================== FIX QUALITY METRICS ====================

    async def create_fix_quality_metrics_batch(self, metrics: list[dict]) -> list[dict]:
        """Create fix quality metric records for a PR."""
        if not metrics:
            return []
        result = await asyncio.to_thread(
            lambda: self.client.table("fix_quality_metrics").insert(metrics).execute()
        )
        return result.data or []

    async def update_fix_quality_metric_by_pr(
        self, pr_repo: str, pr_number: int, data: dict
    ) -> list[dict]:
        """Update fix quality metrics by PR repo and number."""
        result = await asyncio.to_thread(
            lambda: self.client.table("fix_quality_metrics")
            .update(data)
            .eq("pr_repo", pr_repo)
            .eq("pr_number", pr_number)
            .execute()
        )
        return result.data or []

    async def update_fix_quality_feedback(self, scan_id: str, feedback: str) -> list[dict]:
        """Update user feedback for all metrics of a scan."""
        result = await asyncio.to_thread(
            lambda: self.client.table("fix_quality_metrics")
            .update({"user_feedback": feedback})
            .eq("scan_id", scan_id)
            .execute()
        )
        return result.data or []

    # ==================== SCAN LIMITS ====================

    async def get_monthly_scan_count(self, user_id: str, scan_type: str, plan_changed_at: str | None = None) -> int:
        """Get the number of scans a user has performed since the later of
        this month's start or their last plan change.

        Args:
            user_id: The user's ID
            scan_type: 'url' for URL scans, 'repo' for repo scans
            plan_changed_at: ISO timestamp of the user's last plan change (optional)
        Returns:
            Number of scans since the effective start date
        """
        first_of_month = (
            datetime.now(timezone.utc)
            .replace(day=1, hour=0, minute=0, second=0, microsecond=0)
            .isoformat()
        )

        since = first_of_month
        if plan_changed_at and plan_changed_at > first_of_month:
            since = plan_changed_at

        table = "scans" if scan_type == "url" else "repo_scans"

        result = await asyncio.to_thread(
            lambda: self.client.table(table)
            .select("id", count="exact")
            .eq("user_id", user_id)
            .gte("created_at", since)
            .execute()
        )
        return result.count or 0

    # ==================== AI ANALYSIS LIMITS ====================

    async def get_monthly_ai_analysis_count(self, user_id: str) -> int:
        """Count AI analyses this month for a user across all repo scans."""
        first_of_month = (
            datetime.now(timezone.utc)
            .replace(day=1, hour=0, minute=0, second=0, microsecond=0)
            .isoformat()
        )

        # Get all scan IDs belonging to this user
        user_scans = await asyncio.to_thread(
            lambda: self.client.table("repo_scans")
            .select("id")
            .eq("user_id", user_id)
            .execute()
        )
        scan_ids = [s["id"] for s in (user_scans.data or [])]

        if not scan_ids:
            return 0

        result = await asyncio.to_thread(
            lambda: self.client.table("repo_vulnerabilities")
            .select("id", count="exact")
            .eq("ai_analyzed", True)
            .in_("repo_scan_id", scan_ids)
            .gte("updated_at", first_of_month)
            .execute()
        )

        return result.count or 0

    # ==================== MCP USAGE ====================

    async def log_mcp_usage(self, data: dict) -> dict:
        """Insert a row into the mcp_usage table."""
        result = await asyncio.to_thread(
            lambda: self.client.table("mcp_usage").insert({
                "tool_name": data["tool_name"],
                "client_hint": data.get("client_hint"),
                "arguments": data.get("arguments"),
                "duration_ms": data.get("duration_ms"),
                "success": data.get("success", True),
                "error_message": data.get("error_message"),
            }).execute()
        )
        if result.data:
            return result.data[0]
        raise Exception("Failed to log MCP usage")

    # ==================== UTILITY ====================

    def calculate_summary(self, vulnerabilities: list[dict]) -> VulnerabilitySummary:
        """Calculate vulnerability summary by severity"""
        summary = VulnerabilitySummary()

        for vuln in vulnerabilities:
            severity = vuln.get("severity", "info").lower()
            if severity == "critical":
                summary.critical += 1
            elif severity == "high":
                summary.high += 1
            elif severity == "medium":
                summary.medium += 1
            elif severity == "low":
                summary.low += 1
            else:
                summary.info += 1

        return summary


# Singleton instance
_supabase_service: Optional[SupabaseService] = None


def get_supabase_service() -> SupabaseService:
    """Get or create Supabase service instance"""
    global _supabase_service
    if _supabase_service is None:
        _supabase_service = SupabaseService()
    return _supabase_service
