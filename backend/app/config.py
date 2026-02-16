"""
Trust Backend Configuration
Environment variables and settings
"""

import os
from functools import lru_cache
from typing import Optional


class Settings:
    """Application settings from environment variables"""

    # Supabase
    supabase_url: str = os.getenv("SUPABASE_URL", "")
    supabase_service_role_key: str = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")
    supabase_anon_key: str = os.getenv("SUPABASE_ANON_KEY", "")

    # Claude API
    claude_api_key: str = os.getenv("CLAUDE_API_KEY", "")

    # Application
    environment: str = os.getenv("ENVIRONMENT", "development")
    debug: bool = os.getenv("DEBUG", "false").lower() == "true"

    # Nuclei
    nuclei_timeout: int = int(os.getenv("NUCLEI_TIMEOUT", "300"))  # 5 minutes default
    nuclei_rate_limit: int = int(os.getenv("NUCLEI_RATE_LIMIT", "150"))
    nuclei_concurrency: int = int(os.getenv("NUCLEI_CONCURRENCY", "25"))
    nuclei_templates_dir: str = os.getenv("NUCLEI_TEMPLATES_DIR", "/root/nuclei-templates")

    # Scan output directory
    scan_output_dir: str = os.getenv("SCAN_OUTPUT_DIR", "/tmp/trust_scans")

    # Notifications
    resend_api_key: str = os.getenv("RESEND_API_KEY", "")

    # GitHub (for private repo scanning)
    github_token: Optional[str] = os.getenv("GITHUB_TOKEN", None)

    # Repo scan
    repo_scan_timeout: int = int(os.getenv("REPO_SCAN_TIMEOUT", "600"))

    # Admin
    admin_secret: str = os.getenv("ADMIN_SECRET", "")

    # CORS allowed origins
    allowed_origins: list[str] = [
        o.strip()
        for o in os.getenv("ALLOWED_ORIGINS", "").split(",")
        if o.strip()
    ]

    def __init__(self):
        # Create scan output directory if it doesn't exist
        os.makedirs(self.scan_output_dir, exist_ok=True)

    def validate(self) -> list[str]:
        """Validate required settings"""
        errors = []

        if not self.supabase_url:
            errors.append("SUPABASE_URL is required")
        if not self.supabase_service_role_key:
            errors.append("SUPABASE_SERVICE_ROLE_KEY is required")
        if not self.claude_api_key:
            errors.append("CLAUDE_API_KEY is required")

        return errors


@lru_cache()
def get_settings() -> Settings:
    """Get cached settings instance"""
    return Settings()
