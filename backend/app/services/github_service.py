"""
GitHub integration service for PR Auto-Fix.
Uses GitHub REST API to create branches, commit fixes, and open PRs.
"""

import base64
from typing import Optional

import httpx


class GitHubAPIError(Exception):
    """Error from GitHub API."""

    def __init__(self, message: str, status_code: int = 0):
        super().__init__(message)
        self.status_code = status_code


class GitHubService:
    """GitHub REST API client for a specific user's token."""

    def __init__(self, access_token: str):
        self.client = httpx.AsyncClient(
            base_url="https://api.github.com",
            headers={
                "Authorization": f"Bearer {access_token}",
                "Accept": "application/vnd.github+v3+json",
                "X-GitHub-Api-Version": "2022-11-28",
            },
            timeout=30.0,
        )

    async def close(self):
        await self.client.aclose()

    async def _request(self, method: str, path: str, **kwargs) -> dict:
        resp = await self.client.request(method, path, **kwargs)
        if resp.status_code >= 400:
            detail = resp.text[:200]
            raise GitHubAPIError(
                f"GitHub API {method} {path} failed ({resp.status_code}): {detail}",
                status_code=resp.status_code,
            )
        if resp.status_code == 204:
            return {}
        return resp.json()

    async def get_user_info(self) -> dict:
        """Get authenticated user info (username, avatar)."""
        return await self._request("GET", "/user")

    async def create_branch(self, repo: str, base_branch: str, new_branch: str) -> bool:
        """Create a new branch from base_branch."""
        # Get base branch SHA
        ref_data = await self._request("GET", f"/repos/{repo}/git/ref/heads/{base_branch}")
        sha = ref_data["object"]["sha"]

        # Create new branch
        await self._request("POST", f"/repos/{repo}/git/refs", json={
            "ref": f"refs/heads/{new_branch}",
            "sha": sha,
        })
        return True

    async def get_file_content(self, repo: str, path: str, branch: str) -> tuple[str, str]:
        """Get file content and SHA. Returns (decoded_content, file_sha)."""
        data = await self._request("GET", f"/repos/{repo}/contents/{path}", params={"ref": branch})
        content = base64.b64decode(data["content"]).decode("utf-8")
        return content, data["sha"]

    async def update_file(
        self, repo: str, path: str, content: str, message: str, branch: str, sha: str
    ) -> bool:
        """Update (or create) a file on a branch."""
        encoded = base64.b64encode(content.encode("utf-8")).decode("ascii")
        await self._request("PUT", f"/repos/{repo}/contents/{path}", json={
            "message": message,
            "content": encoded,
            "branch": branch,
            "sha": sha,
        })
        return True

    async def create_pull_request(
        self, repo: str, title: str, body: str, head: str, base: str
    ) -> dict:
        """Create a pull request. Returns PR data including html_url."""
        return await self._request("POST", f"/repos/{repo}/pulls", json={
            "title": title,
            "body": body,
            "head": head,
            "base": base,
        })
