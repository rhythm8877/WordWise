"""Talks to Azure AI Speech. The subscription key never leaves this file's requests."""

import time
from xml.sax.saxutils import escape

import httpx

import config
from errors import ApiError

# Azure tokens last 10 minutes. We reuse one for 8 so the browser always gets time to use it.
TOKEN_REUSE_SECONDS = 8 * 60

_token = {"value": None, "fetched_at": 0.0}
_audio_cache = {}


def is_configured():
    return bool(config.AZURE_SPEECH_KEY and config.AZURE_SPEECH_REGION)


def _post(url, headers, content=b""):
    if not is_configured():
        raise ApiError(503, "speech_not_configured", "Azure Speech is not set up on the server yet.")
    headers = {"Ocp-Apim-Subscription-Key": config.AZURE_SPEECH_KEY, **headers}
    try:
        response = httpx.post(url, headers=headers, content=content, timeout=15)
    except httpx.HTTPError as error:
        raise ApiError(502, "speech_unreachable", "Could not reach the speech service.") from error

    if response.status_code in (401, 403):
        raise ApiError(502, "speech_auth_failed", "Azure rejected the speech key or region.")
    if response.status_code == 429:
        raise ApiError(429, "speech_quota", "The speech service is busy or its free quota is used up.")
    if response.status_code != 200:
        raise ApiError(502, "speech_error", f"The speech service returned {response.status_code}.")
    return response


def get_token(fresh=False):
    """Return (token, seconds it is safe to keep using it)."""
    age = time.monotonic() - _token["fetched_at"]
    if fresh or _token["value"] is None or age >= TOKEN_REUSE_SECONDS:
        url = f"https://{config.AZURE_SPEECH_REGION}.api.cognitive.microsoft.com/sts/v1.0/issueToken"
        _token["value"] = _post(url, {"Content-Type": "application/x-www-form-urlencoded"}).text
        _token["fetched_at"] = time.monotonic()
        age = 0
    return _token["value"], int(TOKEN_REUSE_SECONDS - age)


def synthesize(text, audio_format="audio-24khz-48kbitrate-mono-mp3"):
    """Speak `text` in a US English voice and return the audio bytes."""
    cache_key = (text, audio_format)
    if cache_key not in _audio_cache:
        url = f"https://{config.AZURE_SPEECH_REGION}.tts.speech.microsoft.com/cognitiveservices/v1"
        ssml = (
            f"<speak version='1.0' xml:lang='{config.LOCALE}'>"
            f"<voice name='{config.VOICE}'><prosody rate='-10%'>{escape(text)}</prosody></voice></speak>"
        )
        headers = {
            "Content-Type": "application/ssml+xml",
            "X-Microsoft-OutputFormat": audio_format,
            "User-Agent": "speech-practice-app",
        }
        _audio_cache[cache_key] = _post(url, headers, ssml.encode()).content
    return _audio_cache[cache_key]
