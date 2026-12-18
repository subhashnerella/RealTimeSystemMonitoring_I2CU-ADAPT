"""
Reading the carts' patient records from MongoDB.

Carts with mongodb.patient_data_key set upload their patient records encrypted (AES-256-GCM) in
data_encrypted; older carts, or carts without the key, upload them plain in data. The dashboard needs
the same key in PATIENT_DATA_KEY (.env) to show encrypted ones.

The format must match backend/utils/patient_crypto.py in the RealTimeSystem_I2CU-ADAPT cart repository.
"""
import base64
import binascii
import json
import os
from typing import Any, Dict, Optional

FORMAT = "aes-256-gcm/v1"
_AAD = b"i2cu-adapt/patient-data/v1"


def _key() -> Optional[bytes]:
    text = os.getenv("PATIENT_DATA_KEY", "").strip()
    if not text or text == "CHANGE_ME":
        return None
    try:
        key = base64.b64decode(text, validate=True)
    except (binascii.Error, ValueError):
        return None
    return key if len(key) == 32 else None


def decrypt_json(blob: Dict[str, str], key: bytes) -> Any:
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    if blob.get("format") != FORMAT:
        raise ValueError(f"Unknown patient data format: {blob.get('format')}")
    plain = AESGCM(key).decrypt(base64.b64decode(blob["nonce"]), base64.b64decode(blob["ciphertext"]), _AAD)
    return json.loads(plain.decode("utf-8"))


def patient_data_from_doc(doc: Optional[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    """The patient records ({current_patient, patient_history}) of a current_patient document,
    decrypted if needed. None if there is no document. Records that cannot be decrypted come back
    empty with an "_error" explaining why, so the page says so instead of showing nothing."""
    if not doc:
        return None
    blob = doc.get("data_encrypted")
    if not blob:
        data = doc.get("data")
        return dict(data) if isinstance(data, dict) else None

    key = _key()
    if key is None:
        error = "This cart's patient information is encrypted; set PATIENT_DATA_KEY on the dashboard to show it"
    else:
        try:
            data = decrypt_json(blob, key)
            return data if isinstance(data, dict) else None
        except Exception as e:
            print(f"[PatientCrypto] Could not decrypt patient data of {doc.get('icu_cart_id')}: {e}")
            error = "This cart's patient information could not be decrypted: PATIENT_DATA_KEY differs from the cart's key"
    return {"current_patient": {}, "patient_history": [], "_error": error}


if __name__ == "__main__":
    import sys
    if len(sys.argv) >= 2 and sys.argv[1] == "generate-key":
        # A new key, for when no cart has one yet. Every cart and the dashboard must use the same key.
        print(base64.b64encode(os.urandom(32)).decode("ascii"))
    else:
        print("Usage: python -m utils.patient_crypto generate-key")
