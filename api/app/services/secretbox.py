"""Encryption for third-party access tokens (private imports, connected accounts) and signed OAuth state.

AES-256-GCM with a key derived from IMPORT_SECRET_KEY. Every ciphertext is bound to what it belongs to
(associated data such as "job:<id>" or "conn:<user>:<host>"), so a token copied into another row won't decrypt.
Without the key, private imports and connections are switched off; public imports keep working.
"""

import base64
import binascii
import hashlib
import hmac
import json
import os
import time

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from app.config import get_settings
from app.errors import AppError

VERSION = b"\x01"


class SecretsOff(AppError):
    status_code = 503

    def __init__(self, message: str = "private imports and connected accounts are switched off on this server") -> None:
        super().__init__(message)


def _master() -> bytes | None:
    raw = get_settings().import_secret_key.strip()
    if not raw:
        return None
    try:
        key = base64.urlsafe_b64decode(raw.replace("+", "-").replace("/", "_") + "=" * (-len(raw) % 4))
    except (binascii.Error, ValueError):
        raise RuntimeError("IMPORT_SECRET_KEY must be base64") from None
    if len(key) != 32:
        raise RuntimeError("IMPORT_SECRET_KEY must be 32 random bytes, base64-encoded")
    return key


def check_key() -> None:
    """Called at startup: a malformed key is a configuration error, not a silent 'off'."""
    _master()


def enabled() -> bool:
    return _master() is not None


def _sub(purpose: bytes) -> bytes:
    m = _master()
    if m is None:
        raise SecretsOff()
    return hmac.new(m, purpose, hashlib.sha256).digest()


def encrypt(text: str, bound_to: str) -> bytes:
    nonce = os.urandom(12)
    return VERSION + nonce + AESGCM(_sub(b"gg-token-enc-v1")).encrypt(nonce, text.encode(), bound_to.encode())


def decrypt(blob: bytes, bound_to: str) -> str:
    if not blob or blob[:1] != VERSION:
        raise ValueError("unknown token format")
    try:
        return AESGCM(_sub(b"gg-token-enc-v1")).decrypt(blob[1:13], blob[13:], bound_to.encode()).decode()
    except InvalidTag:
        raise ValueError("token can't be decrypted (wrong key or row)") from None


def _b64(b: bytes) -> str:
    return base64.urlsafe_b64encode(b).decode().rstrip("=")


def _unb64(s: str) -> bytes:
    return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))


def sign_state(data: dict, ttl: int = 600) -> str:
    """An OAuth `state`: the payload plus expiry, HMAC-signed. Not secret, but can't be forged or reused elsewhere."""
    body = _b64(json.dumps({**data, "exp": int(time.time()) + ttl, "n": _b64(os.urandom(12))}, separators=(",", ":")).encode())
    sig = _b64(hmac.new(_sub(b"gg-connect-state-v1"), body.encode(), hashlib.sha256).digest())
    return f"{body}.{sig}"


def read_state(state: str) -> dict | None:
    body, _, sig = (state or "").partition(".")
    if not body or not sig or len(state) > 2000:
        return None
    want = _b64(hmac.new(_sub(b"gg-connect-state-v1"), body.encode(), hashlib.sha256).digest())
    if not hmac.compare_digest(want, sig):
        return None
    try:
        data = json.loads(_unb64(body))
    except (ValueError, binascii.Error):
        return None
    if not isinstance(data, dict) or not isinstance(data.get("exp"), int) or data["exp"] < time.time():
        return None
    return data


def pkce_verifier(state: str) -> str:
    """The PKCE code_verifier for a state, derived on the server so it's never stored or sent to the browser."""
    return _b64(hmac.new(_sub(b"gg-connect-pkce-v1"), state.encode(), hashlib.sha256).digest())


def pkce_challenge(verifier: str) -> str:
    return _b64(hashlib.sha256(verifier.encode()).digest())
