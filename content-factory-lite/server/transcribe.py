# Spracherkennung mit Wortzeiten (Whisper large-v3-turbo über MLX, läuft lokal auf Apple Silicon).
#   python transcribe.py <video/audio> <ausgabe.json> [sprache]
# Ausgabe: {"language": "de", "words": [{"w": "Hallo", "s": 0.12, "e": 0.48}, ...]}
# Fortschritt kommt als tqdm-Balken auf stderr, der Server liest die Prozentzahl daraus.
import json
import sys

import mlx_whisper

MODEL = "mlx-community/whisper-large-v3-turbo"


def main():
    src, out = sys.argv[1], sys.argv[2]
    language = sys.argv[3] if len(sys.argv) > 3 and sys.argv[3] != "auto" else None
    result = mlx_whisper.transcribe(
        src,
        path_or_hf_repo=MODEL,
        word_timestamps=True,
        language=language,
        verbose=False,
        # Mit Bezug auf den vorherigen Text: Satzzeichen und Schreibweise bleiben über das ganze Video gleich.
        # Wiederholungsschleifen bei Stille fängt hallucination_silence_threshold ab.
        condition_on_previous_text=True,
        hallucination_silence_threshold=2.0,
        # Beispielsatz mit Satzzeichen: Whisper übernimmt dann Groß- und Kleinschreibung und Interpunktion
        initial_prompt="Okay, hört zu. Das ist wirklich wichtig! Warum? Ganz einfach.",
    )
    words = []
    for seg in result.get("segments", []):
        for w in seg.get("words", []):
            text = w["word"].strip()
            if text:
                words.append({"w": text, "s": round(float(w["start"]), 3), "e": round(float(w["end"]), 3)})
    with open(out, "w", encoding="utf-8") as f:
        json.dump({"language": result.get("language"), "words": words}, f, ensure_ascii=False)


if __name__ == "__main__":
    main()
