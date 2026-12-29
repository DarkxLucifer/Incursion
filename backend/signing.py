"""Server-side Ed25519 signing and salted SHA-256 commitment utilities using PyNaCl."""

from __future__ import annotations

import binascii
import hashlib
import json
import os
import secrets
import time
from typing import Any

from nacl.exceptions import BadSignatureError
from nacl.signing import SigningKey, VerifyKey


def canonical_json(data: Any) -> str:
    """Deterministic canonical JSON serialization (sorted keys, no extra spaces)."""
    return json.dumps(data, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def sha256_hex(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def random_salt_hex(byte_len: int = 16) -> str:
    return secrets.token_hex(byte_len)


def compute_commitment(value: str, salt: str) -> str:
    """Salted SHA-256 commitment so hidden PII stays bound to the signed payload."""
    return sha256_hex(f"{value}|{salt}")


def verify_commitment(value: str, salt: str, expected_hash: str) -> bool:
    return secrets.compare_digest(compute_commitment(value, salt), expected_hash)


def load_signing_key() -> SigningKey:
    seed_hex = os.getenv("ED25519_PRIVATE_KEY_HEX", "").strip()
    if not seed_hex:
        raise RuntimeError(
            "ED25519_PRIVATE_KEY_HEX is missing. Configure it inside backend/.env."
        )
    try:
        seed_bytes = binascii.unhexlify(seed_hex)
    except (binascii.Error, ValueError) as exc:
        raise RuntimeError("ED25519_PRIVATE_KEY_HEX must be valid hex.") from exc
    if len(seed_bytes) != 32:
        raise RuntimeError("ED25519_PRIVATE_KEY_HEX must be exactly 32 bytes (64 hex chars).")
    return SigningKey(seed_bytes)


def get_issuer_info() -> dict[str, str]:
    sk = load_signing_key()
    vk_hex = binascii.hexlify(bytes(sk.verify_key)).decode("ascii")
    return {
        "issuer_name": os.getenv("ISSUER_NAME", "SkillProof Verification Authority"),
        "public_key_hex": vk_hex,
        "signer_key_id": f"sp-ed25519-{vk_hex[:10]}",
    }


def sign_payload(payload: dict[str, Any]) -> tuple[str, str, str, str]:
    """Sign canonical JSON payload with server Ed25519 key.

    Returns: (signature_hex, public_key_hex, signer_key_id, payload_sha256)
    """
    sk = load_signing_key()
    canonical = canonical_json(payload)
    digest = sha256_hex(canonical)
    signed = sk.sign(canonical.encode("utf-8"))
    sig_hex = binascii.hexlify(signed.signature).decode("ascii")
    vk_hex = binascii.hexlify(bytes(sk.verify_key)).decode("ascii")
    key_id = f"sp-ed25519-{vk_hex[:10]}"
    return sig_hex, vk_hex, key_id, digest


def verify_signature(
    payload: dict[str, Any],
    signature_hex: str,
    public_key_hex: str | None = None,
) -> tuple[bool, float, str, str | None]:
    """Verify Ed25519 signature over canonical JSON payload using PyNaCl.

    Returns: (valid, elapsed_ms, payload_sha256, error_message)
    """
    t0 = time.perf_counter()
    try:
        canonical = canonical_json(payload)
        digest = sha256_hex(canonical)
        expected_vk_hex = public_key_hex or get_issuer_info()["public_key_hex"]
        vk = VerifyKey(binascii.unhexlify(expected_vk_hex))
        sig_bytes = binascii.unhexlify(signature_hex.strip())
        vk.verify(canonical.encode("utf-8"), sig_bytes)
        elapsed_ms = round((time.perf_counter() - t0) * 1000, 3)
        return True, elapsed_ms, digest, None
    except BadSignatureError:
        elapsed_ms = round((time.perf_counter() - t0) * 1000, 3)
        canonical = canonical_json(payload)
        return False, elapsed_ms, sha256_hex(canonical), "Signature does not match payload."
    except Exception as exc:
        elapsed_ms = round((time.perf_counter() - t0) * 1000, 3)
        return False, elapsed_ms, "invalid", f"Malformed signature or key: {exc}"
