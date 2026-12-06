"""Compare the VADER baseline with the transformer model on hand-labeled journal entries.

    python eval/evaluate.py                       # uses eval/journal_labeled.csv
    python eval/evaluate.py path/to/other.csv     # columns: text,label[,kind]

Prints accuracy, macro-F1, a confusion matrix per system, accuracy per kind of entry
(plain, negation, sarcasm, mixed, understated) and the entries where the systems disagree.
Also writes eval/RESULTS.md, ready to paste into the README.
"""
import csv
import sys
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.models import Analyzer, label_from_score  # noqa: E402

LABELS = ["negative", "neutral", "positive"]
RESULTS = Path(__file__).parent / "RESULTS.md"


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


def accuracy(gold: list[str], pred: list[str]) -> float:
    return sum(g == p for g, p in zip(gold, pred)) / len(gold) if gold else 0.0


def confusion(gold: list[str], pred: list[str]) -> list[list[int]]:
    """Rows = true label, columns = predicted label, both in LABELS order."""
    counts = Counter(zip(gold, pred))
    return [[counts[(g, p)] for p in LABELS] for g in LABELS]


def md_table(header: list[str], rows: list[list[str]], align_right_from: int = 1) -> str:
    sep = ["---" if i < align_right_from else "---:" for i in range(len(header))]
    lines = ["| " + " | ".join(header) + " |", "| " + " | ".join(sep) + " |"]
    lines += ["| " + " | ".join(r) + " |" for r in rows]
    return "\n".join(lines)


def main(path: str, min_accuracy: float | None = None) -> None:
    rows = list(csv.DictReader(open(path, encoding="utf-8-sig"), skipinitialspace=True))
    # Clean up stray spaces/capitals and refuse typos, so a bad row can't silently count as wrong
    for n, r in enumerate(rows, start=2):  # line 1 is the header
        r["label"] = (r.get("label") or "").strip().lower()
        r["kind"] = (r.get("kind") or "plain").strip().lower()
        if r["label"] not in LABELS:
            sys.exit(f"{path}, line {n}: label {r['label']!r} must be one of {LABELS}")
    gold = [r["label"] for r in rows]
    kinds = [r["kind"] for r in rows]

    analyzer = Analyzer()
    results = [analyzer.analyze(r["text"]) for r in rows]

    systems = {"VADER baseline": [label_from_score(a.baseline_score) for a in results]}
    if analyzer.backend == "transformers":
        systems["RoBERTa"] = [a.label for a in results]

    out: list[str] = []

    def emit(s: str = "") -> None:
        print(s)
        out.append(s)

    emit(f"## Sentiment evaluation\n")
    emit(f"{len(rows)} hand-labeled journal entries, run on {date.today().isoformat()}. "
         f"Labels: {dict(Counter(gold))}.\n")
    if analyzer.backend != "transformers":
        emit("_Transformers not loaded, so only the baseline was evaluated._\n")

    emit(md_table(
        ["System", "Accuracy", "Macro-F1"],
        [[name, f"{accuracy(gold, p):.3f}", f"{macro_f1(gold, p):.3f}"] for name, p in systems.items()],
    ))

    # Accuracy per kind of entry: this is where rule-based models usually fall apart
    by_kind: dict[str, list[int]] = defaultdict(list)
    for i, k in enumerate(kinds):
        by_kind[k].append(i)
    kind_order = sorted(by_kind, key=lambda k: (k != "plain", k))
    emit("\n### Accuracy by kind of entry\n")
    emit(md_table(
        ["Kind", "Entries"] + list(systems),
        [
            [k, str(len(ix))] + [f"{accuracy([gold[i] for i in ix], [p[i] for i in ix]):.2f}" for p in systems.values()]
            for k, ix in ((k, by_kind[k]) for k in kind_order)
        ],
        align_right_from=1,
    ))

    for name, pred in systems.items():
        m = confusion(gold, pred)
        emit(f"\n### Confusion matrix: {name}\n")
        emit("Rows are the true label, columns what the model predicted.\n")
        emit(md_table(["true \\ predicted"] + LABELS, [[LABELS[i]] + [str(c) for c in m[i]] for i in range(3)]))

    if "RoBERTa" in systems:
        v, t = systems["VADER baseline"], systems["RoBERTa"]
        diffs = [(r, g, a, b) for r, g, a, b in zip(rows, gold, v, t) if a != b]
        emit(f"\n### Where the two disagree ({len(diffs)} entries)\n")
        emit(md_table(
            ["Entry", "True", "VADER", "RoBERTa"],
            [[r["text"].replace("|", "/"), g, a, b] for r, g, a, b in diffs],
            align_right_from=99,
        ))

    RESULTS.write_text("\n".join(out) + "\n", encoding="utf-8")
    print(f"\nWrote {RESULTS}")

    # Regression gate for CI: a library or model change must not make the transformer worse.
    if min_accuracy is not None:
        if "RoBERTa" not in systems:
            sys.exit("FAIL: transformer models did not load (the service fell back to VADER)")
        acc = accuracy(gold, systems["RoBERTa"])
        if acc < min_accuracy:
            sys.exit(f"FAIL: RoBERTa accuracy {acc:.3f} is below the required {min_accuracy:.3f}")
        print(f"OK: RoBERTa accuracy {acc:.3f} >= {min_accuracy:.3f}")


if __name__ == "__main__":
    import argparse

    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("csv", nargs="?", default=str(Path(__file__).parent / "journal_labeled.csv"))
    ap.add_argument("--min-accuracy", type=float, help="fail unless the transformer reaches this accuracy")
    args = ap.parse_args()
    main(args.csv, args.min_accuracy)
