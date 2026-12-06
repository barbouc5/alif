#!/usr/bin/env python3
"""
Standalone offline MP3 audio pack generator for Alif & MBA.

Independent from the Android/Capacitor application:
- Requires `edge-tts` installed only on the developer's workstation (`pip install edge-tts`).
- Voice and rate settings are centralized in `scripts/audio_config.json`.
- Never imported or bundled by the Android app; outputs static assets to `public/audio/`.
- Incremental: skips files whose (text, voice, rate, pitch) hash has not changed unless `--force` is passed.

Usage:
  python scripts/generate_audio_pack.py --sample
  python scripts/generate_audio_pack.py --all
"""

from __future__ import annotations

import argparse
import asyncio
import hashlib
import json
import math
import re
import shutil
import struct
import sys
import wave
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

try:
    import edge_tts
except ImportError:
    print(
        "Erreur: le module Python 'edge-tts' n'est pas installé sur ce poste.\n"
        "Installez-le localement avec: python -m pip install --user edge-tts",
        file=sys.stderr,
    )
    sys.exit(1)

SCRIPT_DIR = Path(__file__).resolve().parent
ROOT_DIR = SCRIPT_DIR.parent
CONFIG_PATH = SCRIPT_DIR / "audio_config.json"
PUBLIC_AUDIO_DIR = ROOT_DIR / "public" / "audio"
SAMPLE_DIR = PUBLIC_AUDIO_DIR / "_sample"
HASH_CACHE_FILE = SCRIPT_DIR / "audio_hashes.json"

# Diacritized pronunciation overrides for isolated letter names
# to ensure clear Modern Standard Arabic articulation (الفصحى).
LETTER_SPEECH_OVERRIDES: Dict[str, str] = {
    "أَلِف": "أَلِفْ",
    "بَاء": "بَاءْ",
    "تَاء": "تَاءْ",
    "ثَاء": "ثَاءْ",
    "جِيم": "جِيمْ",
    "حَاء": "حَاءْ",
    "خَاء": "خَاءْ",
    "دَال": "دَالْ",
    "ذَال": "ذَالْ",
    "رَاء": "رَاءْ",
    "زَاي": "زَايْ",
    "سِين": "سِينْ",
    "شِين": "شِينْ",
    "صَاد": "صَادْ",
    "ضَاد": "ضَادْ",
    "طَاء": "طَاءْ",
    "ظَاء": "ظَاءْ",
    "عَيْن": "عَيْنْ",
    "غَيْن": "غَيْنْ",
    "فَاء": "فَاءْ",
    "قَاف": "قَافْ",
    "كَاف": "كَافْ",
    "لَام": "لَامْ",
    "مِيم": "مِيمْ",
    "نُون": "نُونْ",
    "هَاء": "هَاءْ",
    "وَاو": "وَاوْ",
    "يَاء": "يَاءْ",
}


def load_audio_config() -> Dict[str, Any]:
    return json.loads(CONFIG_PATH.read_text(encoding="utf-8"))


def stable_clip_filename(style: str, text: str) -> str:
    """Deterministic ASCII filename from (style, text) so WebView URLs never break on Arabic encoding."""
    digest = hashlib.sha1(f"{style}:{text.strip()}".encode("utf-8")).hexdigest()[:16]
    return f"{style}_{digest}.mp3"


def entry_signature(text: str, voice: str, rate: str, pitch: str) -> str:
    payload = f"{voice}|{rate}|{pitch}|{text}"
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def load_curriculum_and_cue_entries(config: Dict[str, Any]) -> List[Dict[str, str]]:
    """Extracts all Arabic letters, vowels, words from src/data/*.ts + French cues/encouragements."""
    ar_cfg = config["arabic"]
    fr_cfg = config["french"]

    curriculum_txt = (ROOT_DIR / "src" / "data" / "arabicCurriculum.ts").read_text(encoding="utf-8")
    slate_txt = (ROOT_DIR / "src" / "data" / "wordSlateBank.ts").read_text(encoding="utf-8")
    animal_txt = (ROOT_DIR / "src" / "data" / "animalDrawingBank.ts").read_text(encoding="utf-8")

    seen = set()
    entries: List[Dict[str, str]] = []

    def add_arabic(style: str, text: str, label: str = "") -> None:
        clean = text.strip()
        if not clean:
            return
        key = f"{style}:{clean}"
        if key in seen:
            return
        seen.add(key)
        spoken = LETTER_SPEECH_OVERRIDES.get(clean, clean) if style == "letter" else clean
        filename = stable_clip_filename(style, clean)
        entries.append(
            {
                "key": key,
                "style": style,
                "text": clean,
                "spokenText": spoken,
                "voice": ar_cfg["voice"],
                "rate": ar_cfg["rates"][style],
                "pitch": ar_cfg["pitch"],
                "relPath": f"ar/{filename}",
                "label": label or clean,
            }
        )

    for m in re.finditer(r"arabicName:\s*'([^']+)'", curriculum_txt):
        add_arabic("letter", m.group(1), "Lettre")

    for m in re.finditer(
        r"vowels:\s*\{\s*fatha:\s*'([^']+)',\s*kasra:\s*'([^']+)',\s*damma:\s*'([^']+)'",
        curriculum_txt,
    ):
        add_arabic("vowel", m.group(1), "Fatha")
        add_arabic("vowel", m.group(2), "Kasra")
        add_arabic("vowel", m.group(3), "Damma")

    for m in re.finditer(r"exampleWord:\s*'([^']+)'", curriculum_txt):
        add_arabic("word", m.group(1), "Mot exemple")

    for m in re.finditer(r"arabicWord:\s*'([^']+)'", curriculum_txt):
        add_arabic("word", m.group(1), "Mot défi")

    for m in re.finditer(r"arabicTitle:\s*'([^']+)'", curriculum_txt):
        add_arabic("word", m.group(1), "Trésor")

    for m in re.finditer(r"arabicWord:\s*'([^']+)'", slate_txt):
        add_arabic("word", m.group(1), "Mot ardoise")

    for m in re.finditer(r"arabicWord:\s*'([^']+)'", animal_txt):
        add_arabic("word", m.group(1), "Mot animal")

    for category in ("cues", "encouragements"):
        rate = fr_cfg["rates"][category]
        for item in config.get(category, []):
            entries.append(
                {
                    "key": f"cue:{item['id']}",
                    "style": category,
                    "text": item["text"],
                    "spokenText": item["text"],
                    "voice": fr_cfg["voice"],
                    "rate": rate,
                    "pitch": fr_cfg["pitch"],
                    "relPath": f"fr/{item['id']}.mp3",
                    "label": item["text"],
                }
            )

    return entries


def generate_sfx_wavs(sfx_dir: Path) -> Dict[str, str]:
    """Generates lightweight 16-bit 22050Hz mono WAV sound effects so SFX work offline even without WebAudio."""
    sfx_dir.mkdir(parents=True, exist_ok=True)
    sample_rate = 22050

    specs: Dict[str, List[Tuple[float, float, float, float]]] = {
        # (freq_hz, start_s, dur_s, peak_amp)
        "pop": [(587.33, 0.0, 0.11, 0.30)],
        "success": [
            (523.25, 0.00, 0.14, 0.28),
            (659.25, 0.08, 0.16, 0.28),
            (783.99, 0.16, 0.24, 0.30),
        ],
        "tryAgain": [
            (349.23, 0.00, 0.16, 0.25),
            (293.66, 0.13, 0.24, 0.25),
        ],
        "unlock": [
            (587.33, 0.00, 0.14, 0.26),
            (739.99, 0.09, 0.14, 0.26),
            (880.00, 0.18, 0.18, 0.28),
            (1174.66, 0.27, 0.32, 0.30),
        ],
        "fanfare": [
            (523.25, 0.00, 0.24, 0.26),
            (659.25, 0.09, 0.24, 0.26),
            (783.99, 0.18, 0.24, 0.28),
            (1046.50, 0.27, 0.34, 0.30),
        ],
    }

    sfx_clips: Dict[str, str] = {}
    for sfx_name, notes in specs.items():
        total_dur = max(start + dur + 0.04 for _, start, dur, _ in notes)
        total_samples = int(sample_rate * total_dur)
        buf = [0.0] * total_samples

        for freq, start, dur, peak in notes:
            start_idx = int(start * sample_rate)
            dur_samples = int(dur * sample_rate)
            attack = max(1, int(0.015 * sample_rate))
            for i in range(dur_samples):
                idx = start_idx + i
                if idx >= total_samples:
                    break
                if i < attack:
                    env = i / attack
                else:
                    env = math.exp(-4.0 * (i - attack) / max(1, dur_samples - attack))
                # Soft triangle + fundamental sine blend for gentle child-friendly chime
                phase = 2.0 * math.pi * freq * (i / sample_rate)
                sample = 0.7 * math.sin(phase) + 0.3 * math.sin(2.0 * phase) * 0.4
                buf[idx] += sample * peak * env

        out_file = sfx_dir / f"{sfx_name}.wav"
        with wave.open(str(out_file), "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(sample_rate)
            frames = bytearray()
            for val in buf:
                clamped = max(-0.95, min(0.95, val))
                frames.extend(struct.pack("<h", int(clamped * 32767)))
            wf.writeframes(bytes(frames))

        sfx_clips[f"sfx:{sfx_name}"] = f"/audio/sfx/{sfx_name}.wav"

    return sfx_clips


def build_sample_entries(config: Dict[str, Any]) -> List[Dict[str, str]]:
    ar_cfg = config["arabic"]
    fr_cfg = config["french"]
    samples = [
        ("01_lettre_alif.mp3", "أَلِفْ", ar_cfg["voice"], ar_cfg["rates"]["letter"], ar_cfg["pitch"], "Lettre isolée : Alif (أَلِف)"),
        ("02_lettre_ba.mp3", "بَاءْ", ar_cfg["voice"], ar_cfg["rates"]["letter"], ar_cfg["pitch"], "Lettre isolée : Bâ (بَاء)"),
        ("03_lettre_mim.mp3", "مِيمْ", ar_cfg["voice"], ar_cfg["rates"]["letter"], ar_cfg["pitch"], "Lettre isolée : Mîm (مِيم)"),
        ("04_difficile_ha.mp3", "حَاءْ", ar_cfg["voice"], ar_cfg["rates"]["letter"], ar_cfg["pitch"], "Lettre difficile : Hâ soufflé (حَاء)"),
        ("05_difficile_kha.mp3", "خَاءْ", ar_cfg["voice"], ar_cfg["rates"]["letter"], ar_cfg["pitch"], "Lettre difficile : Khâ (خَاء)"),
        ("06_difficile_dad.mp3", "ضَادْ", ar_cfg["voice"], ar_cfg["rates"]["letter"], ar_cfg["pitch"], "Lettre difficile : Dâd emphatique (ضَاد)"),
        ("07_difficile_dha.mp3", "ظَاءْ", ar_cfg["voice"], ar_cfg["rates"]["letter"], ar_cfg["pitch"], "Lettre difficile : Dhâ emphatique (ظَاء)"),
        ("08_difficile_ayn.mp3", "عَيْنْ", ar_cfg["voice"], ar_cfg["rates"]["letter"], ar_cfg["pitch"], "Lettre difficile : ‘Ayn gutturale (عَيْن)"),
        ("09_difficile_ghayn.mp3", "غَيْنْ", ar_cfg["voice"], ar_cfg["rates"]["letter"], ar_cfg["pitch"], "Lettre difficile : Ghayn (غَيْن)"),
        ("10_difficile_qaf.mp3", "قَافْ", ar_cfg["voice"], ar_cfg["rates"]["letter"], ar_cfg["pitch"], "Lettre difficile : Qâf profond (قَاف)"),
        ("11_voyelle_ba_fatha.mp3", "بَ", ar_cfg["voice"], ar_cfg["rates"]["vowel"], ar_cfg["pitch"], "Voyelle courte : بَ (ba)"),
        ("12_voyelle_ba_kasra.mp3", "بِ", ar_cfg["voice"], ar_cfg["rates"]["vowel"], ar_cfg["pitch"], "Voyelle courte : بِ (bi)"),
        ("13_voyelle_ba_damma.mp3", "بُ", ar_cfg["voice"], ar_cfg["rates"]["vowel"], ar_cfg["pitch"], "Voyelle courte : بُ (bou)"),
        ("14_mot_asad.mp3", "أَسَد", ar_cfg["voice"], ar_cfg["rates"]["word"], ar_cfg["pitch"], "Mot simple : أَسَد (Lion)"),
        ("15_mot_qamar.mp3", "قَمَر", ar_cfg["voice"], ar_cfg["rates"]["word"], ar_cfg["pitch"], "Mot simple : قَمَر (Lune)"),
        ("16_mot_shams.mp3", "شَمْس", ar_cfg["voice"], ar_cfg["rates"]["word"], ar_cfg["pitch"], "Mot simple : شَمْس (Soleil)"),
        ("17_mot_tuffah.mp3", "تُفَّاح", ar_cfg["voice"], ar_cfg["rates"]["word"], ar_cfg["pitch"], "Mot simple : تُفَّاح (Pomme)"),
        ("18_consigne_micro.mp3", "Appuie sur le micro et prononce la lettre à voix haute !", fr_cfg["voice"], fr_cfg["rates"]["cues"], fr_cfg["pitch"], "Consigne pédagogique (FR)"),
        ("19_encouragement_bravo.mp3", "Bravo ! Tu as très bien prononcé la lettre !", fr_cfg["voice"], fr_cfg["rates"]["encouragements"], fr_cfg["pitch"], "Encouragement positif (FR)"),
        ("20_encouragement_reessayer.mp3", "Essaie encore, tu vas y arriver !", fr_cfg["voice"], fr_cfg["rates"]["encouragements"], fr_cfg["pitch"], "Encouragement bienveillant (FR)"),
    ]
    return [
        {
            "relPath": fname,
            "spokenText": text,
            "voice": voice,
            "rate": rate,
            "pitch": pitch,
            "label": label,
        }
        for fname, text, voice, rate, pitch, label in samples
    ]


async def synthesize_one(
    text: str,
    voice: str,
    rate: str,
    pitch: str,
    out_path: Path,
    semaphore: asyncio.Semaphore,
) -> Tuple[bool, Optional[str]]:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    last_err = "Erreur inconnue"
    async with semaphore:
        for attempt in range(3):
            try:
                communicate = edge_tts.Communicate(
                    text=text,
                    voice=voice,
                    rate=rate,
                    pitch=pitch,
                )
                await asyncio.wait_for(communicate.save(str(out_path)), timeout=15.0)
                if out_path.exists() and out_path.stat().st_size > 128:
                    return True, None
                last_err = "Fichier MP3 vide"
            except Exception as exc:
                last_err = str(exc) or type(exc).__name__
                await asyncio.sleep(0.6 * (attempt + 1))
    return False, last_err


async def run_sample(config: Dict[str, Any]) -> int:
    SAMPLE_DIR.mkdir(parents=True, exist_ok=True)
    samples = build_sample_entries(config)
    semaphore = asyncio.Semaphore(3)
    failures = 0

    for item in samples:
        out_path = SAMPLE_DIR / item["relPath"]
        ok, err = await synthesize_one(
            text=item["spokenText"],
            voice=item["voice"],
            rate=item["rate"],
            pitch=item["pitch"],
            out_path=out_path,
            semaphore=semaphore,
        )
        if ok:
            print(f"  [OK] {item['relPath']} ({out_path.stat().st_size} o)", flush=True)
        else:
            failures += 1
            print(f"  [ERR] {item['relPath']}: {err}", file=sys.stderr, flush=True)
    return 1 if failures else 0


async def run_all(config: Dict[str, Any], force: bool) -> int:
    if SAMPLE_DIR.exists():
        shutil.rmtree(SAMPLE_DIR, ignore_errors=True)

    PUBLIC_AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    entries = load_curriculum_and_cue_entries(config)

    hashes: Dict[str, str] = {}
    if HASH_CACHE_FILE.exists() and not force:
        try:
            hashes = json.loads(HASH_CACHE_FILE.read_text(encoding="utf-8"))
        except Exception:
            hashes = {}

    semaphore = asyncio.Semaphore(3)
    skipped = 0
    to_generate: List[Tuple[Dict[str, str], Path, str]] = []

    for item in entries:
        out_path = PUBLIC_AUDIO_DIR / item["relPath"]
        sig = entry_signature(item["spokenText"], item["voice"], item["rate"], item["pitch"])
        if not force and hashes.get(item["key"]) == sig and out_path.exists() and out_path.stat().st_size > 128:
            skipped += 1
            continue
        to_generate.append((item, out_path, sig))

    print(
        f"Génération du pack complet ({len(entries)} clips vocaux : "
        f"{len(to_generate)} à générer, {skipped} déjà à jour)...",
        flush=True,
    )

    generated = 0
    failed = 0
    batch_size = 15

    for start in range(0, len(to_generate), batch_size):
        batch = to_generate[start : start + batch_size]

        async def process_entry(item: Dict[str, str], out_path: Path, sig: str) -> None:
            nonlocal generated, failed
            ok, err = await synthesize_one(
                text=item["spokenText"],
                voice=item["voice"],
                rate=item["rate"],
                pitch=item["pitch"],
                out_path=out_path,
                semaphore=semaphore,
            )
            if ok:
                hashes[item["key"]] = sig
                generated += 1
            else:
                failed += 1
                print(f"  [ERR] {item['key']} ({item['relPath']}): {err}", file=sys.stderr, flush=True)

        await asyncio.gather(*(process_entry(i, p, s) for i, p, s in batch))
        HASH_CACHE_FILE.write_text(json.dumps(hashes, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"  Progression : {min(start + batch_size, len(to_generate))}/{len(to_generate)} traités (générés: {generated}, échecs: {failed})", flush=True)

    # Generate offline SFX WAVs
    sfx_clips = generate_sfx_wavs(PUBLIC_AUDIO_DIR / "sfx")

    clips_map: Dict[str, str] = {}
    for item in entries:
        if (PUBLIC_AUDIO_DIR / item["relPath"]).exists():
            clips_map[item["key"]] = f"/audio/{item['relPath']}"
    clips_map.update(sfx_clips)

    manifest = {
        "version": 1,
        "arabicVoice": config["arabic"]["voice"],
        "frenchVoice": config["french"]["voice"],
        "clips": clips_map,
    }
    manifest_path = PUBLIC_AUDIO_DIR / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")

    total_bytes = sum(
        p.stat().st_size
        for p in PUBLIC_AUDIO_DIR.rglob("*")
        if p.is_file() and p.suffix in {".mp3", ".wav"}
    )
    print(
        f"\nPack complet terminé : {len(clips_map)} clips disponibles "
        f"(générés: {generated}, réutilisés: {skipped}, échecs: {failed}, "
        f"SFX: {len(sfx_clips)}, taille totale: {total_bytes / (1024 * 1024):.2f} Mo)."
    )
    return 1 if failed else 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Générateur hors-ligne du pack MP3 Alif & MBA")
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--sample", action="store_true", help="Génère uniquement l'échantillon de validation")
    group.add_argument("--all", action="store_true", help="Génère le pack MP3 complet (incrémental)")
    parser.add_argument("--force", action="store_true", help="Régénère tous les fichiers même inchangés")
    args = parser.parse_args()

    config = load_audio_config()
    if args.sample:
        return asyncio.run(run_sample(config))
    return asyncio.run(run_all(config, force=args.force))


if __name__ == "__main__":
    raise SystemExit(main())
