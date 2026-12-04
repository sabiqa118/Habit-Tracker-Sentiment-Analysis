"""Compare the VADER baseline with the transformer model on labeled journal entries.

    python eval/evaluate.py eval/journal_labeled.csv

Prints accuracy and macro-F1 for each backend. Put the output table in the README:
it's the "I measured it, I didn't just call an API" part of the project.
"""
import csv
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.models import Analyzer, label_from_score  # noqa: E402

LABELS = ["negative", "neutral", "positive"]


def macro_f1(gold: list[str], pred: list[str]) -> float:
    f1s = []
    for lab in LABELS:
        tp = sum(g == p == lab for g, p in zip(gold, pred))
        fp = sum(p == lab and g != lab for g, p in zip(gold, pred))
        fn = sum(g == lab and p != lab for g, p in zip(gold, pred))
        prec = tp / (tp + fp) if tp + fp else 0.0
        rec = tp / (tp + fn) if tp + fn else 0.0
        f1s.append(2 * prec * rec / (prec + rec) if prec + rec else 0.0)
    return sum(f1s) / len(f1s)


def main(path: str) -> None:
    rows = list(csv.DictReader(open(path, encoding="utf-8")))
    gold = [r["label"] for r in rows]
    print(f"{len(rows)} examples, label counts: {dict(Counter(gold))}\n")

    analyzer = Analyzer()
    results = [analyzer.analyze(r["text"]) for r in rows]

    systems = {"VADER baseline": [label_from_score(a.baseline_score) for a in results]}
    if analyzer.backend == "transformers":
        systems["RoBERTa"] = [a.label for a in results]
    else:
        print("(transformers not loaded: only the baseline is evaluated)\n")

    print(f"{'system':<16}{'accuracy':>10}{'macro-F1':>10}")
    for name, pred in systems.items():
        acc = sum(g == p for g, p in zip(gold, pred)) / len(gold)
        print(f"{name:<16}{acc:>10.3f}{macro_f1(gold, pred):>10.3f}")

    if "RoBERTa" in systems:
        print("\nWhere they disagree:")
        for r, v, t in zip(rows, systems["VADER baseline"], systems["RoBERTa"]):
            if v != t:
                print(f"  gold={r['label']:<8} vader={v:<8} roberta={t:<8} {r['text'][:70]}")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else str(Path(__file__).parent / "journal_labeled.csv"))
