"""Local-first, advisory incident triage for synthetic/test logs.

Run with Python 3.10+. AWS Bedrock is optional and never called by default.
The classifier is deliberately rule-based; the model receives derived signals only.
"""
from __future__ import annotations

import argparse
import base64
import gzip
import io
import json
import os
import re
import sys
from pathlib import Path
from typing import Any

MAX_CHARS = 25_000
MAX_LINES = 500
MAX_DECODED_BYTES = 200_000
RULES = (
    ("kubernetes_rollout", "Kubernetes workload health", (
        r"readiness probe (?:failed|failure)", r"liveness probe failed",
        r"crashloopbackoff", r"imagepullbackoff", r"failedscheduling",
        r"deployment .*progress deadline exceeded", r"pod .*not ready",
    ), (
        "Inspect rollout status, workload events and probe configuration.",
        "Compare the intended revision with the last known-good revision.",
        "Check ready endpoints and resource capacity before any change.",
    )),
    ("database_contention", "Database contention or connectivity", (
        r"lock wait timeout", r"deadlock found", r"too many connections",
        r"database connection (?:failed|refused)", r"sqlstate\[40001\]",
        r"mysql.*(?:timeout|connection refused)", r"query.*(?:timed out|timeout)",
    ), (
        "Inspect database sessions, lock waits and active transactions.",
        "Compare application connection pressure with database capacity.",
        "Review slow-query evidence and execution plans before mitigation.",
    )),
    ("network_egress", "Network reachability or DNS", (
        r"no route to host", r"network is unreachable", r"dns.*(?:failure|timeout)",
        r"temporary failure in name resolution", r"connection timed out",
        r"connection reset by peer", r"upstream connect error",
    ), (
        "Inspect DNS, effective routes, subnet associations and security rules.",
        "Test connectivity from an approved diagnostic workload.",
        "Correlate the onset with recent network or policy changes.",
    )),
    ("resource_pressure", "Resource pressure or exhaustion", (
        r"oomkilled", r"out of memory", r"no space left on device",
        r"disk pressure", r"memory pressure", r"cpu throttling",
    ), (
        "Check memory, CPU, disk usage and resource requests or limits.",
        "Correlate the resource signal with workload events and application logs.",
        "Identify the saturated resource before adjusting capacity.",
    )),
)
ERROR = re.compile(r"\b(?:error|fatal|critical|panic)\b", re.I)
WARNING = re.compile(r"\bwarn(?:ing)?\b", re.I)
FATAL = re.compile(r"\b(?:fatal|critical|panic|oomkilled)\b", re.I)
REDACTIONS = (
    (re.compile(r"(?i)\b(?:authorization\s*:\s*)?bearer\s+[A-Za-z0-9._~+/=-]+"), "[REDACTED_BEARER]"),
    (re.compile(r"(?i)\b(?:password|passwd|token|api[_-]?key|secret|access[_-]?key)\s*[:=]\s*(?:\"[^\"]*\"|'[^']*'|[^\s,;]+)"), "[REDACTED_CREDENTIAL]"),
    (re.compile(r"\b(?:AKIA|ASIA)[A-Z0-9]{16}\b"), "[REDACTED_AWS_KEY]"),
    (re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b"), "[REDACTED_EMAIL]"),
)

def redact(text: str) -> str:
    for pattern, replacement in REDACTIONS:
        text = pattern.sub(replacement, text)
    return text

def analyze_logs(log_text: str) -> dict[str, Any]:
    """Classify a bounded input; return ranked hypotheses and read-only checks."""
    if not isinstance(log_text, str):
        raise ValueError("log_text must be a string")
    if len(log_text) > MAX_CHARS:
        raise ValueError(f"Input exceeds {MAX_CHARS} characters")
    lines = [(i, redact(line.strip())) for i, line in enumerate(log_text.splitlines(), 1)
             if line.strip()]
    if not lines:
        raise ValueError("Provide at least one non-empty log line")
    if len(lines) > MAX_LINES:
        raise ValueError(f"Input exceeds {MAX_LINES} non-empty lines")

    errors = sum(bool(ERROR.search(line)) for _, line in lines)
    warnings = sum(bool(WARNING.search(line)) and not ERROR.search(line) for _, line in lines)
    signals = []
    for key, title, patterns, checks in RULES:
        hits = [(number, line[:220]) for number, line in lines
                if any(re.search(pattern, line, re.I) for pattern in patterns)]
        if hits:
            signals.append({
                "id": key, "title": title, "matches": len(hits),
                "evidence": [{"line": n, "excerpt": excerpt} for n, excerpt in hits[:3]],
                "checks": list(checks),
            })
    signals.sort(key=lambda item: (-item["matches"], item["id"]))
    error_ratio = errors / len(lines)
    severe = any(FATAL.search(line) for _, line in lines)
    level = "high" if severe or (errors >= 2 and error_ratio >= 0.30) else (
        "investigate" if errors or warnings or signals else "no_signal")
    return {
        "mode": "rule_based",
        "severity": level,
        "total_lines": len(lines),
        "error_lines": errors,
        "warning_lines": warnings,
        "other_lines": len(lines) - errors - warnings,
        "error_percentage": round(error_ratio * 100, 1),
        "signals": signals,
        "next_step": (
            "Correlate the ranked signals with metrics and recent changes; confirm with a human operator."
            if signals else
            "No known signature matched. Inspect service context and metrics; absence of a match is not proof of health."
        ),
        "limitations": "Heuristic triage of bounded input; not an SLO, root-cause determination, or automated remediation.",
    }

def cloudwatch_text(event: dict[str, Any]) -> str | None:
    """Decode a CloudWatch Logs subscription envelope without unbounded decompression."""
    data = event.get("awslogs")
    if not isinstance(data, dict) or not isinstance(data.get("data"), str):
        raise ValueError("Invalid CloudWatch envelope")
    encoded = data["data"]
    if len(encoded) > MAX_DECODED_BYTES * 2:
        raise ValueError("Encoded event too large")
    try:
        compressed = base64.b64decode(encoded, validate=True)
        with gzip.GzipFile(fileobj=io.BytesIO(compressed)) as stream:
            raw = stream.read(MAX_DECODED_BYTES + 1)
        if len(raw) > MAX_DECODED_BYTES:
            raise ValueError("Decoded event too large")
        payload = json.loads(raw)
    except (OSError, EOFError, UnicodeError, json.JSONDecodeError, ValueError) as exc:
        raise ValueError("Invalid or oversized CloudWatch log payload") from exc
    if not isinstance(payload, dict):
        raise ValueError("Invalid CloudWatch payload")
    if payload.get("messageType") == "CONTROL_MESSAGE":
        return None
    events = payload.get("logEvents")
    if payload.get("messageType") != "DATA_MESSAGE" or not isinstance(events, list):
        raise ValueError("Invalid CloudWatch data message")
    if len(events) > MAX_LINES or any(not isinstance(e, dict) or not isinstance(e.get("message"), str) for e in events):
        raise ValueError("Invalid or oversized CloudWatch event list")
    joined = "\n".join(e["message"] for e in events)
    if len(joined) > MAX_CHARS:
        raise ValueError("CloudWatch log text too large")
    return joined

def bedrock_advice(result: dict[str, Any], model_id: str, client: Any = None) -> str:
    """Send only derived aggregate signals (never raw logs or excerpts) to Bedrock."""
    if not model_id or not isinstance(model_id, str):
        raise ValueError("An enabled Bedrock model ID is required")
    if client is None:
        import boto3  # Optional; imported only on the opted-in path.
        client = boto3.client("bedrock-runtime")
    context = {
        "severity": result["severity"],
        "total_lines": result["total_lines"],
        "error_lines": result["error_lines"],
        "warning_lines": result["warning_lines"],
        "signals": [{"id": x["id"], "matches": x["matches"], "checks": x["checks"]} for x in result["signals"]],
    }
    response = client.converse(
        modelId=model_id,
        system=[{"text": (
            "You are an incident-summary assistant. Summarize the supplied derived signals, "
            "state uncertainty, and propose read-only verification. Do not invent evidence, "
            "declare a confirmed root cause, request secrets, or recommend executing changes."
        )}],
        messages=[{"role": "user", "content": [{"text": json.dumps(context, sort_keys=True)}]}],
        inferenceConfig={"maxTokens": 280, "temperature": 0.1},
    )
    blocks = response["output"]["message"]["content"]
    text = "\n".join(x["text"] for x in blocks if "text" in x and isinstance(x["text"], str)).strip()
    if not text:
        raise ValueError("Empty text response")
    return text[:2400]

def lambda_handler(event: dict[str, Any], context: Any = None) -> dict[str, Any]:
    """IAM-invoked Lambda event, or CloudWatch subscription event. No remediation."""
    if not isinstance(event, dict):
        raise ValueError("Event must be an object")
    is_cloudwatch = "awslogs" in event
    text = cloudwatch_text(event) if is_cloudwatch else event.get("log_text")
    if text is None and is_cloudwatch:
        return {"status": "control_message_ignored"}
    result = analyze_logs(text)
    # Opt-in twice: explicit invocation intent plus environment configuration.
    result["bedrock"] = {"status": "disabled"}
    if not is_cloudwatch and event.get("use_bedrock") is True:
        model_id = os.environ.get("BEDROCK_MODEL_ID", "")
        if os.environ.get("BEDROCK_ENABLED", "").lower() != "true" or not model_id:
            result["bedrock"] = {"status": "not_configured"}
        else:
            try:
                result["bedrock"] = {
                    "status": "advisory", "text": bedrock_advice(result, model_id),
                    "note": "Model output is unverified and requires human review.",
                }
            except Exception:
                # Preserve deterministic output; do not echo provider exceptions or input.
                result["bedrock"] = {"status": "unavailable", "note": "Rule-based output retained."}
    return result

def main() -> int:
    parser = argparse.ArgumentParser(description="Analyze synthetic/test logs without changing infrastructure.")
    parser.add_argument("log_file", type=Path)
    parser.add_argument("--bedrock", action="store_true", help="Request optional Bedrock advisory (may incur charges).")
    args = parser.parse_args()
    try:
        with args.log_file.open("r", encoding="utf-8") as source:
            text = source.read(MAX_CHARS + 1)
        result = lambda_handler({"log_text": text, "use_bedrock": args.bedrock})
    except (OSError, ValueError) as exc:
        print(f"Input error: {exc}", file=sys.stderr)
        return 2
    print(json.dumps(result, indent=2))
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
