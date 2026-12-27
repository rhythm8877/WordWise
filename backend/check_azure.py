"""Proves Azure pronunciation assessment works, using one word and no microphone.

Azure's own US voice says "water", then Azure scores that recording twice:
against the right word and against a wrong one. Real scoring gives a high score,
then a low one. Run with:  python check_azure.py
"""

import base64
import json
import sys

import httpx

import config
import speech
from errors import ApiError


def assess(audio, expected_word, token):
    settings = {
        "ReferenceText": expected_word,
        "GradingSystem": "HundredMark",
        "Granularity": "Phoneme",
        "PhonemeAlphabet": "IPA",
    }
    response = httpx.post(
        f"https://{config.AZURE_SPEECH_REGION}.stt.speech.microsoft.com"
        "/speech/recognition/conversation/cognitiveservices/v1",
        params={"language": config.LOCALE, "format": "detailed"},
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "audio/wav; codecs=audio/pcm; samplerate=16000",
            "Pronunciation-Assessment": base64.b64encode(json.dumps(settings).encode()).decode(),
        },
        content=audio,
        timeout=30,
    )
    response.raise_for_status()
    result = response.json()
    if result.get("RecognitionStatus") != "Success":
        sys.exit(f"Azure answered but did not score the clip: {result.get('RecognitionStatus')}")
    return result["NBest"][0]


def accuracy(item):
    # The REST API puts scores on the item itself; the SDK nests them.
    return item.get("PronunciationAssessment", item).get("AccuracyScore")


def main():
    if not speech.is_configured():
        sys.exit("Fill in AZURE_SPEECH_KEY and AZURE_SPEECH_REGION in backend/.env first.")
    try:
        token, _ = speech.get_token()
        print("1. Key and region accepted, got a short-lived token")
        audio = speech.synthesize("water", "riff-16khz-16bit-mono-pcm")
        print(f"2. US English voice works ({len(audio):,} bytes of audio)")
        right, wrong = assess(audio, "water", token), assess(audio, "music", token)
    except ApiError as error:
        sys.exit(f"FAILED: {error.message}")
    except httpx.HTTPError as error:
        sys.exit(f"FAILED: {error}")

    print(f"3. Said 'water', expected 'water': {accuracy(right)}/100")
    for phoneme in right["Words"][0].get("Phonemes", []):
        print(f"      /{phoneme['Phoneme']}/  {accuracy(phoneme)}")
    print(f"4. Said 'water', expected 'music': {accuracy(wrong)}/100")

    if accuracy(right) >= config.PASS_THRESHOLD > accuracy(wrong):
        print("\nAll good. Real en-US pronunciation assessment is working.")
    else:
        sys.exit("\nAzure replied, but the scores look wrong. Copy this output to Claude.")


if __name__ == "__main__":
    main()
