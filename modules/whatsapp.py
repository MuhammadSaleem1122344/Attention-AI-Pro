"""WhatsApp bot (Twilio WhatsApp API).

Users send a selfie to your WhatsApp number; Twilio forwards it to
POST /api/whatsapp/webhook; the server analyzes the picture in memory and replies with the
attention score and tips. Pictures are never written to disk or kept after the reply.

Enable by setting TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN (see README → WhatsApp bot).
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import os
import urllib.error
import urllib.request
from typing import Any, Dict, Mapping, Optional
from urllib.parse import urlparse
from xml.sax.saxutils import escape

MAX_MEDIA_BYTES = 10 * 1024 * 1024


def credentials() -> Optional[tuple]:
    sid = os.environ.get("TWILIO_ACCOUNT_SID", "").strip()
    token = os.environ.get("TWILIO_AUTH_TOKEN", "").strip()
    return (sid, token) if sid and token else None


def expected_signature(auth_token: str, url: str, params: Mapping[str, str]) -> str:
    """Twilio request signature: base64(HMAC-SHA1(token, url + sorted key/value pairs))."""
    payload = url + "".join(f"{k}{params[k]}" for k in sorted(params))
    digest = hmac.new(auth_token.encode("utf-8"), payload.encode("utf-8"), hashlib.sha1).digest()
    return base64.b64encode(digest).decode("ascii")


def signature_valid(auth_token: str, url: str, params: Mapping[str, str], signature: str) -> bool:
    if not signature:
        return False
    return hmac.compare_digest(expected_signature(auth_token, url, params), signature)


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):  # noqa: D401
        return None


def _is_twilio_host(url: str) -> bool:
    host = (urlparse(url).hostname or "").lower()
    return urlparse(url).scheme == "https" and (host == "twilio.com" or host.endswith(".twilio.com"))


def download_media(url: str, account_sid: str, auth_token: str) -> bytes:
    """Download a Twilio media file into memory (never to disk)."""
    if not _is_twilio_host(url):
        raise ValueError("Media URL is not a Twilio URL.")
    auth = base64.b64encode(f"{account_sid}:{auth_token}".encode()).decode()
    opener = urllib.request.build_opener(_NoRedirect)
    req = urllib.request.Request(url, headers={"Authorization": f"Basic {auth}"})
    try:
        resp = opener.open(req, timeout=20)
        target = None
    except urllib.error.HTTPError as err:  # Twilio redirects to a signed CDN URL
        if err.code in (301, 302, 303, 307, 308) and err.headers.get("Location"):
            target = err.headers["Location"]
            resp = None
        else:
            raise
    if target:
        resp = urllib.request.urlopen(urllib.request.Request(target), timeout=20)  # signed URL: no auth header
    data = resp.read(MAX_MEDIA_BYTES + 1)
    if len(data) > MAX_MEDIA_BYTES:
        raise ValueError("Picture is too large.")
    return data


def twiml(message: str) -> str:
    return f'<?xml version="1.0" encoding="UTF-8"?><Response><Message>{escape(message)}</Message></Response>'


HELP_TEXT = (
    "👋 Hi! I'm AttentionAI Pro.\n\n"
    "Send me a clear selfie (face the camera, good light) and I'll rate your focus, "
    "fatigue and head pose, with tips to improve.\n\n"
    "🔒 Your picture is analyzed in memory and never saved."
)


def format_result(result: Dict[str, Any]) -> str:
    """Short WhatsApp reply from a /api/analyze/photo-style result dict."""
    if not result.get("face_detected"):
        return (
            "🙈 I couldn't find a clear face in that picture.\n"
            "Try again facing the camera in good light, without sunglasses.\n\n"
            "🔒 Your picture was not saved."
        )
    score = float(result.get("attention_score", 0))
    emoji = "🟢" if score >= 75 else "🟡" if score >= 50 else "🟠" if score >= 30 else "🔴"
    gp = result.get("gaze_pose") or {}
    lines = [
        "🎯 *AttentionAI Pro result*",
        f"{emoji} Attention: *{score:.0f}%* — {result.get('state_label', '')}",
        f"🧠 Focus persona: {result.get('focus_persona', '—')}",
        f"😴 Fatigue: {float(result.get('fatigue_index', 0)):.0f}%",
    ]
    if gp:
        lines.append(f"👀 Gaze: {gp.get('gaze_direction', '—')} · yaw {gp.get('yaw', 0)}° · pitch {gp.get('pitch', 0)}°")
    scene = result.get("yolo_scene") or {}
    if scene.get("phone_detected"):
        lines.append("📵 A phone is in view — put it away to focus better.")
    tips = [t for t in (result.get("coaching_tips") or []) if t][:2]
    if tips:
        lines.append("")
        lines.append("💡 Tips:")
        lines.extend(f"• {t}" for t in tips)
    if result.get("guard_note"):
        lines.append(f"\nℹ️ {result['guard_note']}")
    lines.append("\n🔒 Your picture was analyzed in memory and not saved.")
    return "\n".join(lines)[:1500]
