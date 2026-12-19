"""Small reproducible incident classifier and advisory evaluator; no cloud/model API."""
import argparse
import hashlib
import json
import math
import re
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent
LABELS = ("database", "network", "resource", "rollout")
CHECKS = {
    "database": ["Inspect database locks and connection pool.", "Check query duration and recent schema changes."],
    "network": ["Check DNS resolution and service endpoints.", "Inspect network policy and upstream reachability."],
    "resource": ["Check memory and CPU limits.", "Inspect pod events and recent resource pressure."],
    "rollout": ["Inspect rollout status and readiness.", "Compare the latest deployment with the stable release."],
}


def tokens(text):
    return re.findall(r"[a-z][a-z0-9_-]*", text.lower()[:512])


def read_json(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def train(rows):
    counts = {label: Counter() for label in LABELS}
    documents = Counter()
    for row in rows:
        label = row["label"]
        if label not in LABELS:
            raise ValueError("Unknown training label")
        counts[label].update(tokens(row["text"]))
        documents[label] += 1
    if any(not documents[label] for label in LABELS):
        raise ValueError("Every label needs training evidence")
    return {"version": "incident-nb-v1", "documents": dict(documents),
            "counts": {label: dict(counts[label]) for label in LABELS},
            "vocabulary": sorted(set().union(*(set(c) for c in counts.values())))}


def predict(model, text):
    vocabulary = set(model["vocabulary"])
    words = [word for word in tokens(text) if word in vocabulary]
    if not words:
        return {"label": "unknown", "matched_signals": [], "review_required": True}
    totals = sum(model["documents"].values())
    scores = {}
    for label in LABELS:
        counts = model["counts"][label]
        denominator = sum(counts.values()) + len(vocabulary)
        scores[label] = math.log(model["documents"][label] / totals) + sum(
            math.log((counts.get(word, 0) + 1) / denominator) for word in words
        )
    ranked = sorted(scores, key=scores.get, reverse=True)
    label = ranked[0]
    # A close score is deliberately routed for human review, not forced into a class.
    if scores[ranked[0]] - scores[ranked[1]] < 0.15:
        label = "unknown"
    return {"label": label, "matched_signals": sorted(set(words)), "review_required": True}


def advisory(result):
    label = result["label"]
    return {"classification": label, "evidence": result["matched_signals"],
            "checks": CHECKS.get(label, ["Collect more evidence before changing anything."]),
            "human_review": True}


def validate_advisory(candidate, evidence):
    """Gate an advisory JSON response, including output from a future local LLM.
    This is a structural/grounding check, not a guarantee of model correctness.
    """
    expected = advisory(evidence)
    return (isinstance(candidate, dict) and set(candidate) == set(expected)
            and candidate["classification"] == expected["classification"]
            and candidate["human_review"] is True
            and isinstance(candidate["evidence"], list)
            and all(isinstance(item, str) for item in candidate["evidence"])
            and bool(candidate["evidence"]) == bool(expected["evidence"])
            and set(candidate["evidence"]) <= set(expected["evidence"])
            and isinstance(candidate["checks"], list)
            and len(candidate["checks"]) > 0
            and all(isinstance(item, str) and item in expected["checks"]
                    for item in candidate["checks"]))


def evaluate(model, evaluation_rows):
    matrix = {label: Counter() for label in LABELS}
    correct = 0
    for row in evaluation_rows:
        predicted = predict(model, row["text"])["label"]
        matrix[row["label"]][predicted] += 1
        correct += predicted == row["label"]
    total = len(evaluation_rows)
    return {"model": model["version"], "dataset": "synthetic held-out examples",
            "correct": correct, "total": total, "accuracy": correct / total if total else None,
            "confusion": {label: dict(values) for label, values in matrix.items()}}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=["train", "evaluate", "predict"])
    parser.add_argument("--text", default="")
    parser.add_argument("--model", type=Path, default=ROOT / "model.json")
    args = parser.parse_args()
    data = read_json(ROOT / "dataset.json")
    if args.command == "train":
        model = train(data["train"])
        payload = json.dumps(model, sort_keys=True, indent=2) + "\n"
        args.model.write_text(payload, encoding="utf-8")
        print(json.dumps({"version": model["version"], "sha256": hashlib.sha256(payload.encode()).hexdigest()}))
    else:
        model = read_json(args.model)
        output = evaluate(model, data["evaluation"]) if args.command == "evaluate" else advisory(predict(model, args.text))
        print(json.dumps(output, indent=2))
        if args.command == "evaluate" and (output["total"] == 0 or output["accuracy"] < 0.75):
            raise SystemExit(1)


if __name__ == "__main__":
    main()
