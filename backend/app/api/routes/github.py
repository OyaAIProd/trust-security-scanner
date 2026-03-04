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


def _safe_str(value) -> str:
    """Safely convert a nullable DB value to str. Handles None from NULL columns."""
    if value is None:
        return ""
    return str(value)


def _normalize_file_path(file_path: str) -> str:
    """Strip temp directory prefixes from file paths stored during scan."""
    import re as _re
    # Pattern: /tmp/trust_repo_XXXXX/actual/path → actual/path
    # Also handle /tmp/*/, /var/folders/*/ patterns from different OS/CI envs
    cleaned = _re.sub(r"^/tmp/trust_repo_[^/]+/", "", file_path)
    cleaned = _re.sub(r"^/tmp/[^/]+/", "", cleaned)
    cleaned = _re.sub(r"^/var/folders/[^/]+/[^/]+/[^/]+/[^/]+/", "", cleaned)
    return cleaned.lstrip("/")


def _apply_package_json_fix(content: str, before_code: str, after_code: str) -> tuple[str, str]:
    """Smart package.json version update. Returns (modified_content, strategy).

    The AI stores simplified snippets like:
        before: {"dependencies": {"next": "15.5.9"}}
        after:  {"dependencies": {"next": "16.1.5"}}

    We extract the package name + old/new versions and do a targeted replacement.
    """
    import json as _json
    try:
        before_obj = _json.loads(before_code)
        after_obj = _json.loads(after_code)
    except _json.JSONDecodeError:
        return content, "failed"  # fallback: return unmodified

    modified = content
    matched = False
    for section in ("dependencies", "devDependencies", "peerDependencies", "optionalDependencies"):
        old_deps = before_obj.get(section, {})
        new_deps = after_obj.get(section, {})
        for pkg_name, old_ver in old_deps.items():
            new_ver = new_deps.get(pkg_name)
            if not new_ver or old_ver == new_ver:
                continue
            # Replace "pkg": "^old_ver" → "pkg": "^new_ver" in actual file
            # Handle version prefixes like ^, ~, >=, etc.
            import re as _re
            pattern = _re.compile(
                rf'("{_re.escape(pkg_name)}"\s*:\s*")([\^~>=<]*)({_re.escape(old_ver)})"'
            )
            def _ver_repl(m):
                prefix = m.group(2)  # preserve existing ^, ~, etc.
                # Strip prefix from new_ver if AI included one
                clean_new = _re.sub(r'^[\^~>=<]+', '', new_ver)
                return f'{m.group(1)}{prefix}{clean_new}"'
            new_modified = pattern.sub(_ver_repl, modified, count=1)
            if new_modified != modified:
                matched = True
            modified = new_modified

    return modified, ("exact" if matched else "failed")


_DEPENDENCY_FILES = {
    "package.json",
    "requirements.txt", "requirements-dev.txt", "requirements_dev.txt",
    "pyproject.toml",
    "go.mod",
    "pom.xml",
    "Gemfile",
    "Cargo.toml",
    "composer.json",
}
# NOTE: Lock files (package-lock.json, go.sum, Cargo.lock, Gemfile.lock) are excluded
# because manual version edits break their integrity checksums.


def _is_dependency_file(file_path: str) -> bool:
    """Check if a file is a dependency manifest."""
    import os
    basename = os.path.basename(file_path)
    return basename in _DEPENDENCY_FILES


def _apply_dependency_fix(content: str, file_path: str, vuln: dict) -> tuple[str, str]:
    """Apply dependency version fix using scanner fields directly (package_name, installed_version, fixed_version).

    Falls back to AI before/after code if scanner fields are missing.
    Returns (modified_content, strategy).
    """
    import re as _re
    import os

    package_name = _safe_str(vuln.get("package_name")).strip()
    installed_version = _safe_str(vuln.get("installed_version")).strip()
    fixed_version = _safe_str(vuln.get("fixed_version")).strip()
    basename = os.path.basename(file_path)

    # If we don't have the scanner fields, fall back to AI-based approach
    if not package_name or not fixed_version:
        before = _safe_str(vuln.get("before_code")).strip()
        after = _safe_str(vuln.get("after_code")).strip()
        if basename == "package.json":
            return _apply_package_json_fix(content, before, after)
        return _apply_code_fix(content, before, after)

    # Clean version prefixes from fixed_version
    clean_fixed = _re.sub(r'^[\^~>=<]+', '', fixed_version)
    escaped_pkg = _re.escape(package_name)

    modified = content

    if basename in ("package.json", "composer.json"):
        # JSON: "pkg": "^ver" → "pkg": "^fixed_ver"
        if installed_version:
            escaped_ver = _re.escape(installed_version)
            pattern = _re.compile(
                rf'("{escaped_pkg}"\s*:\s*")([\^~>=<]*)({escaped_ver})"'
            )
            def _ver_repl(m):
                return f'{m.group(1)}{m.group(2)}{clean_fixed}"'
            modified = pattern.sub(_ver_repl, modified, count=1)
        else:
            # No installed version known — try to match any version string
            pattern = _re.compile(
                rf'("{escaped_pkg}"\s*:\s*")([\^~>=<]*)([0-9][^"]*)"'
            )
            def _ver_repl_any(m):
                return f'{m.group(1)}{m.group(2)}{clean_fixed}"'
            modified = pattern.sub(_ver_repl_any, modified, count=1)

    elif basename in ("requirements.txt", "requirements-dev.txt", "requirements_dev.txt"):
        # Python: pkg==ver or pkg>=ver
        if installed_version:
            pattern = _re.compile(
                rf'^({escaped_pkg}\s*[>=!~]=*\s*){_re.escape(installed_version)}',
                _re.MULTILINE,
            )
            modified = pattern.sub(rf'\g<1>{clean_fixed}', modified, count=1)
        else:
            pattern = _re.compile(
                rf'^({escaped_pkg}\s*[>=!~]=*\s*)[0-9][^\s]*',
                _re.MULTILINE,
            )
            modified = pattern.sub(rf'\g<1>{clean_fixed}', modified, count=1)

    elif basename == "pyproject.toml":
        # TOML: pkg = ">=ver" or pkg = "^ver" or pkg = {version = "ver"}
        if installed_version:
            pattern = _re.compile(
                rf'({escaped_pkg}\s*=\s*"[>=<^~]*)({_re.escape(installed_version)})"'
            )
            modified = pattern.sub(rf'\g<1>{clean_fixed}"', modified, count=1)
        else:
            pattern = _re.compile(
                rf'({escaped_pkg}\s*=\s*"[>=<^~]*)([0-9][^"]*)"'
            )
            modified = pattern.sub(rf'\g<1>{clean_fixed}"', modified, count=1)

    elif basename == "go.mod":
        # Go: module v1.2.3
        if installed_version:
            pattern = _re.compile(
                rf'({escaped_pkg}\s+)v?{_re.escape(installed_version)}'
            )
            modified = pattern.sub(rf'\g<1>v{clean_fixed}', modified, count=1)
        else:
            pattern = _re.compile(
                rf'({escaped_pkg}\s+)v?[0-9][^\s]*'
            )
            modified = pattern.sub(rf'\g<1>v{clean_fixed}', modified, count=1)

    elif basename == "pom.xml":
        # Maven: find <artifactId>pkg</artifactId> then update nearby <version>
        art_pattern = _re.compile(
            rf'(<artifactId>\s*{escaped_pkg}\s*</artifactId>\s*\n?\s*<version>)[^<]*(</version>)'
        )
        modified = art_pattern.sub(rf'\g<1>{clean_fixed}\g<2>', modified, count=1)

    elif basename == "Gemfile":
        # Ruby: gem 'pkg', '~> ver'
        if installed_version:
            pattern = _re.compile(
                rf"""(gem\s+['"]({escaped_pkg})['"],\s*['"][~><=]*\s*){_re.escape(installed_version)}"""
            )
            modified = pattern.sub(rf'\g<1>{clean_fixed}', modified, count=1)
        else:
            pattern = _re.compile(
                rf"""(gem\s+['"]({escaped_pkg})['"],\s*['"][~><=]*\s*)[0-9][^'"]*"""
            )
            modified = pattern.sub(rf'\g<1>{clean_fixed}', modified, count=1)

    elif basename == "Cargo.toml":
        # Rust: pkg = "ver"
        if installed_version:
            pattern = _re.compile(
                rf'({escaped_pkg}\s*=\s*"[>=<^~]*)({_re.escape(installed_version)})"'
            )
            modified = pattern.sub(rf'\g<1>{clean_fixed}"', modified, count=1)
        else:
            pattern = _re.compile(
                rf'({escaped_pkg}\s*=\s*"[>=<^~]*)([0-9][^"]*)"'
            )
            modified = pattern.sub(rf'\g<1>{clean_fixed}"', modified, count=1)

    else:
        # Unknown dependency file — try AI fallback
        before = _safe_str(vuln.get("before_code")).strip()
        after = _safe_str(vuln.get("after_code")).strip()
        return _apply_code_fix(content, before, after)

    if modified != content:
        return modified, "sca_direct"

    # Fallback to AI before/after if direct replacement didn't match
    before = _safe_str(vuln.get("before_code")).strip()
    after = _safe_str(vuln.get("after_code")).strip()
    if before and after:
        if basename == "package.json":
            return _apply_package_json_fix(content, before, after)
        return _apply_code_fix(content, before, after)

    return content, "failed"


def _apply_code_fix(content: str, before_code: str, after_code: str, line_number: int | None = None) -> tuple[str, str]:
    """Apply code fix with flexible matching. Returns (modified_content, strategy).

    Strategy:
    1. Exact match (stripped)
    2. Whitespace-normalized match
    3. Line-by-line core pattern match
    4. Fuzzy match (difflib SequenceMatcher, threshold 0.7)
    """
    import difflib as _difflib

    before = before_code.strip()
    after = after_code.strip()

    if not before or not after:
        return content, "failed"

    # 1) Exact match
    if before in content:
        return content.replace(before, after, 1), "exact"

    # 2) Try matching with normalized whitespace (collapse multiple spaces/tabs)
    import re as _re

    def normalize_ws(s: str) -> str:
        return _re.sub(r'[ \t]+', ' ', s)

    norm_before = normalize_ws(before)
    norm_content = normalize_ws(content)
    if norm_before in norm_content:
        idx = norm_content.index(norm_before)
        orig_pos = 0
        norm_pos = 0
        while norm_pos < idx and orig_pos < len(content):
            if content[orig_pos] in ' \t' and (orig_pos + 1 < len(content)) and content[orig_pos + 1] in ' \t':
                while orig_pos < len(content) and content[orig_pos] in ' \t':
                    orig_pos += 1
                norm_pos += 1
            else:
                orig_pos += 1
                norm_pos += 1
        end_orig = orig_pos
        end_norm = norm_pos
        while end_norm < norm_pos + len(norm_before) and end_orig < len(content):
            if content[end_orig] in ' \t' and (end_orig + 1 < len(content)) and content[end_orig + 1] in ' \t':
                while end_orig < len(content) and content[end_orig] in ' \t':
                    end_orig += 1
                end_norm += 1
            else:
                end_orig += 1
                end_norm += 1
        return content[:orig_pos] + after + content[end_orig:], "whitespace"

    # 3) Line-by-line: find the first distinctive line of before_code in content
    before_lines = [l.strip() for l in before.splitlines() if l.strip()]
    content_lines = content.splitlines(keepends=True)

    if before_lines:
        key_line = max(before_lines, key=lambda l: len(l) if len(l) > 5 else 0)
        if key_line and len(key_line) > 10:
            # If line_number is known, prioritize ±10 line range
            search_ranges = []
            if line_number and line_number > 0:
                start = max(0, line_number - 11)
                end = min(len(content_lines), line_number + 10)
                search_ranges.append((start, end))
            search_ranges.append((0, len(content_lines)))

            for s_start, s_end in search_ranges:
                for i in range(s_start, s_end):
                    cl = content_lines[i]
                    if key_line in cl.strip():
                        indent = cl[: len(cl) - len(cl.lstrip())]
                        after_indented = "\n".join(
                            (indent + al if al.strip() else al)
                            for al in after.splitlines()
                        )
                        end_i = min(i + len(before_lines), len(content_lines))
                        return "".join(content_lines[:i]) + after_indented + "\n" + "".join(content_lines[end_i:]), "line_by_line"

    # 4) Fuzzy match — sliding window with SequenceMatcher
    before_line_count = len(before.splitlines())
    best_ratio = 0.0
    best_start = 0
    best_end = 0

    # If line_number given, search nearby first
    search_order = list(range(len(content_lines)))
    if line_number and line_number > 0:
        center = min(line_number - 1, len(content_lines) - 1)
        nearby = list(range(max(0, center - 10), min(len(content_lines), center + 11)))
        rest = [i for i in search_order if i not in set(nearby)]
        search_order = nearby + rest

    window_sizes = range(max(1, before_line_count - 2), min(before_line_count + 3, len(content_lines) + 1))
    for win in window_sizes:
        for i in search_order:
            if i + win > len(content_lines):
                continue
            chunk = "".join(content_lines[i:i + win]).rstrip("\n")
            ratio = _difflib.SequenceMatcher(None, before, chunk).ratio()
            if ratio > best_ratio:
                best_ratio = ratio
                best_start = i
                best_end = i + win

    if best_ratio >= 0.7:
        indent = content_lines[best_start][: len(content_lines[best_start]) - len(content_lines[best_start].lstrip())]
        after_indented = "\n".join(
            (indent + al if al.strip() else al)
            for al in after.splitlines()
        )
        return "".join(content_lines[:best_start]) + after_indented + "\n" + "".join(content_lines[best_end:]), "fuzzy"

    return content, "failed"


@router.post("/github/create-fix-pr")
async def create_fix_pr(body: dict, current_user=Depends(require_auth)):
    """
    Create a GitHub PR with vulnerability fixes.

    Body:
    - scan_id: UUID of the repo scan
    - vulnerability_ids: list of vulnerability UUIDs to fix (optional, defaults to all)
    - target_branch: base branch for PR (optional, defaults to scan's branch)
    """
    import re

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
    match = re.search(r"github\.com/([A-Za-z0-9_.\-]+/[A-Za-z0-9_.\-]+)", repo_url)
    if not match:
        raise HTTPException(status_code=400, detail="Could not extract repo from scan URL")
    repo = match.group(1).rstrip("/").removesuffix(".git")

    # Get vulnerabilities to fix
    vulns = await supabase.get_repo_vulnerabilities_by_scan(scan_id)

    if vulnerability_ids:
        id_set = set(vulnerability_ids)
        vulns = [v for v in vulns if v["id"] in id_set]

    # Filter out false positives
    vulns = [v for v in vulns if not v.get("is_false_positive")]

    # Fixable: have before/after code OR are dependency vulns with scanner fields
    fixable = [
        v for v in vulns
        if v.get("file_path") and (
            (v.get("before_code") and v.get("after_code"))
            or (v.get("package_name") and v.get("fixed_version"))
        )
    ]
    if not fixable:
        raise HTTPException(status_code=400, detail="No fixable vulnerabilities found (need AI analysis with before/after code)")

    # Normalize file paths — strip temp dir prefixes
    for v in fixable:
        v["file_path"] = _normalize_file_path(v["file_path"])

    # Skip vulns pointing to build artifacts / cache
    fixable = [v for v in fixable if not any(
        seg in v["file_path"] for seg in (".next/", "node_modules/", ".cache/", "dist/", "build/")
    )]
    if not fixable:
        raise HTTPException(status_code=400, detail="No fixable vulnerabilities in source files (all are in build artifacts)")

    # Create fix PR
    gh = GitHubService(gh_token)
    try:
        short_id = scan_id[:8]
        fix_branch = f"trust-security/fix-{short_id}"

        # Check if user has push access to the repo
        has_push = await gh.has_push_access(repo)

        if has_push:
            # User owns or has write access → work directly on the repo
            work_repo = repo
            pr_head = fix_branch
            logger.info(f"User has push access to {repo}, creating branch directly")
        else:
            # No write access → fork first, then create cross-repo PR
            logger.info(f"User lacks push access to {repo}, forking...")
            user_info = await gh.get_user_info()
            username = user_info["login"]
            work_repo = await gh.fork_repo(repo)
            pr_head = f"{username}:{fix_branch}"
            logger.info(f"Forked to {work_repo}, will create PR with head={pr_head}")

            # Sync fork's base branch with upstream to avoid conflicts
            await gh.sync_fork(work_repo, base_branch)

        # Create branch on the work repo (original or fork)
        try:
            await gh.create_branch(work_repo, base_branch, fix_branch)
        except GitHubAPIError as e:
            if e.status_code == 422:
                pass  # Branch already exists
            else:
                raise

        # Group fixes by file path to batch file updates
        files_to_fix: dict[str, list[dict]] = {}
        for v in fixable:
            fp = v["file_path"]
            files_to_fix.setdefault(fp, []).append(v)

        files_changed = 0
        skipped_files = []
        vuln_strategies: dict[str, str] = {}  # vuln_id → strategy
        for file_path, file_vulns in files_to_fix.items():
            try:
                content, sha = await gh.get_file_content(work_repo, file_path, fix_branch)
            except GitHubAPIError:
                logger.warning(f"Could not read {file_path} from {work_repo}, skipping")
                skipped_files.append(file_path)
                for v in file_vulns:
                    vuln_strategies[v["id"]] = "failed"
                continue

            modified = content

            for v in file_vulns:
                before = v.get("before_code", "")
                after = v.get("after_code", "")
                if _is_dependency_file(file_path):
                    modified, strategy = _apply_dependency_fix(modified, file_path, v)
                else:
                    modified, strategy = _apply_code_fix(
                        modified, before, after,
                        line_number=v.get("line_number"),
                    )
                vuln_strategies[v["id"]] = strategy

            if modified != content:
                vuln_names = ", ".join(v["name"][:60] for v in file_vulns)
                await gh.update_file(
                    work_repo, file_path, modified,
                    f"fix: {vuln_names}",
                    fix_branch, sha,
                )
                files_changed += 1

        if files_changed == 0:
            detail = "No files were modified. The before_code may not match the current source."
            if skipped_files:
                detail += f" Skipped files (not found): {', '.join(skipped_files)}"
            raise HTTPException(status_code=400, detail=detail)

        # Create PR (always on the ORIGINAL repo, head differs for forks)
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
            repo,  # PR is always created on the ORIGINAL repo
            title=f"fix: security vulnerabilities (Trust scan {short_id})",
            body=pr_body,
            head=pr_head,  # 'branch' for direct, 'username:branch' for fork
            base=base_branch,
        )

        pr_number = pr.get("number", 0)
        pr_url = pr.get("html_url", "")

        # Register webhook on the repo for PR merge/close tracking
        try:
            from app.config import get_settings
            _settings = get_settings()
            webhook_url = "https://trust-backend-knnd76vaqq-du.a.run.app/webhooks/github"
            created = await gh.ensure_repo_webhook(repo, webhook_url, _settings.github_webhook_secret)
            if created:
                logger.info("webhook_registered", repo=repo)
        except Exception as wh_err:
            logger.warning("webhook_registration_failed", repo=repo, error=str(wh_err))

        # Record fix quality metrics
        try:
            metrics = [
                {
                    "scan_id": scan_id,
                    "vulnerability_id": v["id"],
                    "code_match_strategy": vuln_strategies.get(v["id"], "failed"),
                    "code_match_success": vuln_strategies.get(v["id"], "failed") != "failed",
                    "pr_number": pr_number,
                    "pr_repo": repo,
                    "context_level": "file",
                }
                for v in fixable
            ]
            await supabase.create_fix_quality_metrics_batch(metrics)
        except Exception as metrics_err:
            logger.warning("fix_quality_metrics_save_failed", error=str(metrics_err))

        return {
            "pr_url": pr_url,
            "pr_number": pr_number,
            "branch": fix_branch,
            "files_changed": files_changed,
            "vulnerabilities_fixed": len(fixable),
        }

    except GitHubAPIError as e:
        logger.error(f"GitHub API error creating fix PR: {e}")
        raise HTTPException(status_code=502, detail=f"GitHub API error: {e}")
    finally:
        await gh.close()


@router.post("/github/fix-feedback")
async def submit_fix_feedback(body: dict, current_user=Depends(require_auth)):
    """Submit user feedback on a fix PR quality."""
    scan_id = body.get("scan_id")
    feedback = body.get("feedback")
    if not scan_id or feedback not in ("positive", "negative"):
        raise HTTPException(status_code=400, detail="scan_id and feedback ('positive'/'negative') required")

    supabase = get_supabase_service()
    try:
        await supabase.update_fix_quality_feedback(scan_id, feedback)
    except Exception as e:
        logger.error("fix_feedback_save_failed", scan_id=scan_id, error=str(e))
        raise HTTPException(status_code=500, detail="Failed to save feedback")
    return {"status": "ok"}


@router.get("/admin/fix-metrics")
async def get_fix_metrics(current_user=Depends(require_auth)):
    """Get fix quality metrics dashboard data (match rates by strategy and vuln type)."""
    supabase = get_supabase_service()

    # Check admin (pro user for now)
    user_data = await supabase.get_user(current_user.id)
    if (user_data or {}).get("plan", "free") != "pro":
        raise HTTPException(status_code=403, detail="Pro subscription required")

    try:
        # Query fix_quality_metrics table for aggregate stats
        result = await supabase.client.table("fix_quality_metrics").select("*").execute()
        rows = result.data or []

        total = len(rows)
        success = sum(1 for r in rows if r.get("code_match_success"))
        match_rate = round(success / total * 100, 1) if total else 0

        # By strategy
        strategy_counts: dict[str, dict] = {}
        for r in rows:
            s = r.get("code_match_strategy", "unknown")
            if s not in strategy_counts:
                strategy_counts[s] = {"total": 0, "success": 0}
            strategy_counts[s]["total"] += 1
            if r.get("code_match_success"):
                strategy_counts[s]["success"] += 1

        return {
            "total_fixes": total,
            "successful_fixes": success,
            "match_rate_pct": match_rate,
            "by_strategy": {
                k: {
                    **v,
                    "rate_pct": round(v["success"] / v["total"] * 100, 1) if v["total"] else 0,
                }
                for k, v in strategy_counts.items()
            },
        }
    except Exception as e:
        logger.error("fix_metrics_query_failed", error=str(e))
        raise HTTPException(status_code=500, detail="Failed to query metrics")
