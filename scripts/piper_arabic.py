"""Synthesize a vocalized Arabic input with Piper's automatic diacritics off."""

import sys
import wave
from pathlib import Path

from piper_tts import PiperVoice


def load_voice(model):
    voice = PiperVoice.load(Path(model))
    if voice.config.espeak_voice != "ar":
        raise ValueError("The vocalized Arabic profile requires an Arabic Piper voice")
    voice.use_tashkeel = False
    return voice


def write_wav(voice, text, path):
    with wave.open(str(path), "wb") as target:
        voice.synthesize_wav(text, target)


if __name__ == "__main__":
    model, wav = sys.argv[1:]
    write_wav(load_voice(model), sys.stdin.read().removesuffix("\n"), wav)
