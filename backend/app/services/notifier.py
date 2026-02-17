"""
Trust Backend - Notification Service
Sends scan result notifications via email (Resend) and Slack webhook.
"""

import httpx

from app.config import get_settings
from app.logging_config import get_logger

logger = get_logger(__name__)

# Frontend report URL base
REPORT_BASE_URL = "https://trust-scanner.vercel.app/report"


async def send_notifications(schedule: dict, scan_result: dict) -> None:
    """Send all configured notifications for a completed scheduled scan."""
    email = schedule.get("notification_email")
    slack_url = schedule.get("slack_webhook_url")

    if email:
        await send_email_notification(email, scan_result)

    if slack_url:
        await send_slack_notification(slack_url, scan_result)


async def send_email_notification(email: str, scan_result: dict) -> None:
    """Send email notification via Resend API. Skips silently if RESEND_API_KEY is not set."""
    settings = get_settings()
    resend_key = getattr(settings, "resend_api_key", "")
    if not resend_key:
        logger.info("email_notification_skipped", reason="RESEND_API_KEY not configured")
        return

    scan_id = scan_result["scan_id"]
    target_url = scan_result["target_url"]
    score = scan_result.get("score", "N/A")
    grade = scan_result.get("grade", "N/A")
    summary = scan_result.get("summary", {})
    report_url = f"{REPORT_BASE_URL}/{scan_id}"

    subject = f"Trust Scan Report: {target_url} - Score {score}/100 (Grade {grade})"

    html_body = f"""
    <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #1a1a2e;">Trust Security Scan Report</h2>
        <p><strong>Target:</strong> {target_url}</p>
        <p><strong>Score:</strong> {score}/100 (Grade: <strong>{grade}</strong>)</p>

        <table style="border-collapse: collapse; width: 100%; margin: 16px 0;">
            <tr style="background: #1a1a2e; color: white;">
                <th style="padding: 8px;">Critical</th>
                <th style="padding: 8px;">High</th>
                <th style="padding: 8px;">Medium</th>
                <th style="padding: 8px;">Low</th>
                <th style="padding: 8px;">Info</th>
            </tr>
            <tr style="text-align: center;">
                <td style="padding: 8px; color: #dc2626;">{summary.get('critical', 0)}</td>
                <td style="padding: 8px; color: #ea580c;">{summary.get('high', 0)}</td>
                <td style="padding: 8px; color: #d97706;">{summary.get('medium', 0)}</td>
                <td style="padding: 8px; color: #2563eb;">{summary.get('low', 0)}</td>
                <td style="padding: 8px; color: #6b7280;">{summary.get('info', 0)}</td>
            </tr>
        </table>

        <p><a href="{report_url}" style="display: inline-block; padding: 10px 20px; background: #1a1a2e; color: white; text-decoration: none; border-radius: 6px;">View Full Report</a></p>
        <p style="color: #666; font-size: 12px; margin-top: 24px;">This is an automated notification from Trust Security Scanner.</p>
    </div>
    """

    try:
        async with httpx.AsyncClient(timeout=10) as client:
            resp = await client.post(
                "https://api.resend.com/emails",
                headers={
                    "Authorization": f"Bearer {resend_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "from": "Trust Scanner <noreply@trust-scanner.dev>",
                    "to": [email],
                    "subject": subject,
                    "html": html_body,
                },
            )
            if resp.status_code < 300:
                logger.info("email_sent", recipient=email)
            else:
                logger.warning("email_send_failed", status_code=resp.status_code, response=resp.text)
    except Exception as e:
        logger.error("email_notification_error", error=str(e))


async def send_slack_notification(webhook_url: str, scan_result: dict) -> None:
    """Send Slack notification via incoming webhook."""
    scan_id = scan_result["scan_id"]
    target_url = scan_result["target_url"]
    score = scan_result.get("score", "N/A")
    grade = scan_result.get("grade", "N/A")
    summary = scan_result.get("summary", {})
    report_url = f"{REPORT_BASE_URL}/{scan_id}"

    # Choose color based on grade
    grade_colors = {"A": "#22c55e", "B": "#84cc16", "C": "#eab308", "D": "#f97316", "F": "#ef4444"}
    color = grade_colors.get(str(grade)[:1], "#6b7280")

    payload = {
        "attachments": [
            {
                "color": color,
                "blocks": [
                    {
                        "type": "header",
                        "text": {"type": "plain_text", "text": "Trust Security Scan Report"},
                    },
                    {
                        "type": "section",
                        "fields": [
                            {"type": "mrkdwn", "text": f"*Target:*\n{target_url}"},
                            {"type": "mrkdwn", "text": f"*Score:*\n{score}/100 (Grade: *{grade}*)"},
                        ],
                    },
                    {
                        "type": "section",
                        "fields": [
                            {"type": "mrkdwn", "text": f"*Critical:* {summary.get('critical', 0)}"},
                            {"type": "mrkdwn", "text": f"*High:* {summary.get('high', 0)}"},
                            {"type": "mrkdwn", "text": f"*Medium:* {summary.get('medium', 0)}"},
                            {"type": "mrkdwn", "text": f"*Low:* {summary.get('low', 0)}"},
                        ],
                    },
                    {
                        "type": "actions",
                        "elements": [
                            {
                                "type": "button",
                                "text": {"type": "plain_text", "text": "View Full Report"},
                                "url": report_url,
                                "style": "primary",
                            }
                        ],
                    },
                ],
            }
        ]
    }

    try:
        async with httpx.AsyncClient(timeout=10) as client:
            resp = await client.post(webhook_url, json=payload)
            if resp.status_code == 200:
                logger.info("slack_notification_sent")
            else:
                logger.warning("slack_send_failed", status_code=resp.status_code, response=resp.text)
    except Exception as e:
        logger.error("slack_notification_error", error=str(e))
