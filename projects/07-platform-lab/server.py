"""Local demonstration service with bounded routes and Prometheus metrics."""
import json
import os
import threading
import time
from collections import Counter
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit, parse_qs
from model import advisory, predict, read_json, ROOT

BUCKETS = (0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0)
MODEL = read_json(ROOT / "model.json")


class Metrics:
    def __init__(self, fail_every=0):
        self.lock = threading.Lock()
        self.calls = 0
        self.fail_every = max(0, fail_every)
        self.requests = Counter()
        self.buckets = Counter()
        self.duration = 0.0

    def work(self):
        started = time.monotonic()
        with self.lock:
            self.calls += 1
            status = 503 if self.fail_every and self.calls % self.fail_every == 0 else 200
        elapsed = time.monotonic() - started
        with self.lock:
            self.requests[status] += 1
            self.duration += elapsed
            for limit in BUCKETS:
                if elapsed <= limit:
                    self.buckets[limit] += 1
        return status

    def exposition(self):
        with self.lock:
            count = sum(self.requests.values())
            lines = ["# HELP lab_http_requests_total Completed synthetic work requests.",
                     "# TYPE lab_http_requests_total counter",
                     *[f'lab_http_requests_total{{route="/work",status="{status}"}} {self.requests[status]}' for status in (200, 503)],
                     "# HELP lab_work_duration_seconds Synthetic work handler duration (not end-to-end latency).",
                     "# TYPE lab_work_duration_seconds histogram",
                     *[f'lab_work_duration_seconds_bucket{{le="{limit}"}} {self.buckets[limit]}' for limit in BUCKETS],
                     f'lab_work_duration_seconds_bucket{{le="+Inf"}} {count}',
                     f"lab_work_duration_seconds_count {count}",
                     f"lab_work_duration_seconds_sum {self.duration:.9f}"]
        return "\n".join(lines) + "\n"


def make_server(host="127.0.0.1", port=0, fail_every=0):
    metrics = Metrics(fail_every)

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *_):
            pass  # Avoid persisting supplied demo text in access logs.

        def respond(self, status, body, content_type="application/json"):
            if not isinstance(body, bytes):
                body = json.dumps(body).encode()
            self.send_response(status)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self):
            route = urlsplit(self.path)
            if route.path in ("/healthz", "/readyz"):
                self.respond(200, {"ok": True})
            elif route.path == "/work":
                status = metrics.work()
                self.respond(status, {"ok": status == 200, "synthetic": True})
            elif route.path == "/metrics":
                self.respond(200, metrics.exposition().encode(), "text/plain; version=0.0.4; charset=utf-8")
            elif route.path == "/predict":
                try:
                    text = parse_qs(route.query, max_num_fields=4).get("text", [""])[0]
                except ValueError:
                    self.respond(400, {"error": "Invalid query"})
                    return
                if not text.strip() or len(text) > 512:
                    self.respond(400, {"error": "Provide 1–512 characters of synthetic text"})
                    return
                self.respond(200, advisory(predict(MODEL, text)))
            else:
                self.respond(404, {"error": "Not found"})

    return ThreadingHTTPServer((host, port), Handler)


if __name__ == "__main__":
    with make_server(os.getenv("HOST", "127.0.0.1"), int(os.getenv("PORT", "8080")),
                     int(os.getenv("FAIL_EVERY", "0"))) as server:
        print(f"Local lab listening on {server.server_address}", flush=True)
        server.serve_forever()
