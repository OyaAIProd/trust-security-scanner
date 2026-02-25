"""
Trust Backend GitHub Integration Routes
GET  /api/github/connection     - Check GitHub connection status
POST /api/github/connect        - Exchange OAuth code for access token
DELETE /api/github/connection    - Disconnect GitHub
POST /api/github/create-fix-pr  - Create a fix PR for repo scan vulnerabilities
"""

from typing import Optional

import httpx
from fastapi import APIRouter, HTTPException, Depends

from app.logging_config import get_logger
from app.config import get_settings
from app.services.supabase_client import get_supabase_service
from app.services.github_service import GitHubService, GitHubAPIError
from app.api.auth import require_auth

logger = get_logger(__name__)
router = APIRouter(tags=["github"])


@router.get("/github/connection")
async def get_github_connection(current_user=Depends(require_auth)):
    """Check if user has a GitHub connection."""
    supabase = get_supabase_service()
    conn = await supabase.get_github_connection(current_user.id)
    if not conn:
        return {"connected": False}
    return {
        "connected": True,
        "github_username": conn.get("github_username"),
        "github_avatar_url": conn.get("github_avatar_url"),
    }


@router.post("/github/connect")
async def connect_github(body: dict, current_user=Depends(require_auth)):
    """Exchange GitHub OAuth code for access token and store connection."""
    code = body.get("code")
    if not code:
        raise HTTPException(status_code=400, detail="OAuth code is required")

    settings = get_settings()
    if not settings.github_app_client_id or not settings.github_app_client_secret:
        raise HTTPException(status_code=500, detail="GitHub OAuth not configured")

    # Exchange code for access token
    async with httpx.AsyncClient(timeout=15.0) as client:
        resp = await client.post(
            "https://github.com/login/oauth/access_token",
            json={
                "client_id": settings.github_app_client_id,
                "client_secret": settings.github_app_client_secret,
                "code": code,
            },
            headers={"Accept": "application/json"},
        )

    if resp.status_code != 200:
        raise HTTPException(status_code=400, detail="Failed to exchange OAuth code")

    token_data = resp.json()
    access_token = token_data.get("access_token")
    if not access_token:
        error = token_data.get("error_description", token_data.get("error", "Unknown error"))
        raise HTTPException(status_code=400, detail=f"GitHub OAuth error: {error}")

    scopes = token_data.get("scope", "")

    # Get user info from GitHub
    gh = GitHubService(access_token)
    try:
        user_info = await gh.get_user_info()
    finally:
        await gh.close()

    # Store connection
    supabase = get_supabase_service()
    await supabase.upsert_github_connection(
        user_id=current_user.id,
        access_token=access_token,
        username=user_info.get("login"),
        avatar_url=user_info.get("avatar_url"),
        scopes=scopes,
    )

    return {
        "connected": True,
        "github_username": user_info.get("login"),
        "github_avatar_url": user_info.get("avatar_url"),
    }


@router.delete("/github/connection")
async def disconnect_github(current_user=Depends(require_auth)):
    """Remove GitHub connection."""
    supabase = get_supabase_service()
    await supabase.delete_github_connection(current_user.id)
    return {"connected": False}


@router.post("/github/create-fix-pr")
async def create_fix_pr(body: dict, current_user=Depends(require_auth)):
    """
    Create a GitHub PR with vulnerability fixes.

    Body:
    - scan_id: UUID of the repo scan
    - vulnerability_ids: list of vulnerability UUIDs to fix (optional, defaults to all)
    - target_branch: base branch for PR (optional, defaults to scan's branch)
    """
    # Pro-only feature
    supabase = get_supabase_service()
    user_data = await supabase.get_user(current_user.id)
    if (user_data or {}).get("plan", "free") != "pro":
        raise HTTPException(status_code=403, detail="Pro subscription required")

    scan_id = body.get("scan_id")
    if not scan_id:
        raise HTTPException(status_code=400, detail="scan_id is required")

    vulnerability_ids = body.get("vulnerability_ids")
    target_branch = body.get("target_branch")

    # Get GitHub token
    gh_token = await supabase.get_github_access_token(current_user.id)
    if not gh_token:
        raise HTTPException(status_code=400, detail="GitHub not connected. Please connect GitHub first.")

    # Get scan data
    scan = await supabase.get_repo_scan(scan_id)
    if not scan:
        raise HTTPException(status_code=404, detail="Repo scan not found")
    if scan["status"] != "completed":
        raise HTTPException(status_code=400, detail="Scan is not completed yet")

    base_branch = target_branch or scan.get("branch", "main")
    repo_url = scan.get("repo_url", "")

    # Extract owner/repo from URL
    import re
    match = re.search(r"github\.com/([A-Za-z0-9_.\-]+/[A-Za-z0-9_.\-]+)", repo_url)
    if not match:
        raise HTTPException(status_code=400, detail="Could not extract repo from scan URL")
    repo = match.group(1).rstrip("/").removesuffix(".git")

    # Get vulnerabilities to fix
    vulns = await supabase.get_repo_vulnerabilities_by_scan(scan_id)

    if vulnerability_ids:
        id_set = set(vulnerability_ids)
        vulns = [v for v in vulns if v["id"] in id_set]

    # Only fix vulns that have before_code and after_code
    fixable = [v for v in vulns if v.get("before_code") and v.get("after_code") and v.get("file_path")]
    if not fixable:
        raise HTTPException(status_code=400, detail="No fixable vulnerabilities found (need AI analysis with before/after code)")

    # Create fix PR
    gh = GitHubService(gh_token)
    try:
        short_id = scan_id[:8]
        fix_branch = f"trust-security/fix-{short_id}"

        # Create branch
        try:
            await gh.create_branch(repo, base_branch, fix_branch)
        except GitHubAPIError as e:
            if e.status_code == 422:
                # Branch already exists — that's ok
                pass
            else:
                raise

        # Group fixes by file path to batch file updates
        files_to_fix: dict[str, list[dict]] = {}
        for v in fixable:
            fp = v["file_path"]
            files_to_fix.setdefault(fp, []).append(v)

        files_changed = 0
        for file_path, file_vulns in files_to_fix.items():
            try:
                content, sha = await gh.get_file_content(repo, file_path, fix_branch)
            except GitHubAPIError:
                logger.warning(f"Could not read {file_path} from {repo}, skipping")
                continue

            modified = content
            for v in file_vulns:
                before = v["before_code"].strip()
                after = v["after_code"].strip()
                if before in modified:
                    modified = modified.replace(before, after, 1)

            if modified != content:
                vuln_names = ", ".join(v["name"] for v in file_vulns)
                await gh.update_file(
                    repo, file_path, modified,
                    f"fix: {vuln_names}",
                    fix_branch, sha,
                )
                files_changed += 1

        if files_changed == 0:
            raise HTTPException(status_code=400, detail="No files were modified. The before_code may not match the current source.")

        # Create PR
        vuln_lines = []
        for v in fixable:
            sev = (v.get("severity") or "info").upper()
            vuln_lines.append(f"- [{sev}] {v['name']} (`{v.get('file_path', 'N/A')}`)")

        pr_body = (
            f"## Security Fixes by Trust Security\n\n"
            f"Scan ID: `{scan_id}`\n"
            f"Score: {scan.get('score', 'N/A')}/100 (Grade {scan.get('grade', 'N/A')})\n\n"
            f"### Fixed Vulnerabilities ({len(fixable)})\n"
            + "\n".join(vuln_lines)
            + "\n\n---\n"
            + "Generated by [Trust Security](https://www.trust-scan.me)"
        )

        pr = await gh.create_pull_request(
            repo,
            title=f"fix: security vulnerabilities (Trust scan {short_id})",
            body=pr_body,
            head=fix_branch,
            base=base_branch,
        )

        return {
            "pr_url": pr.get("html_url", ""),
            "pr_number": pr.get("number", 0),
            "branch": fix_branch,
            "files_changed": files_changed,
            "vulnerabilities_fixed": len(fixable),
        }

    except GitHubAPIError as e:
        logger.error(f"GitHub API error creating fix PR: {e}")
        raise HTTPException(status_code=502, detail=f"GitHub API error: {e}")
    finally:
        await gh.close()
