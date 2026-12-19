"""Generate explicitly bounded localhost traffic for the monitoring exercise."""
import argparse
import time
from collections import Counter
from urllib.request import urlopen
from urllib.error import HTTPError, URLError

parser = argparse.ArgumentParser()
parser.add_argument("--requests", type=int, default=60, choices=range(1, 301), metavar="1..300")
parser.add_argument("--delay", type=float, default=0.5)
args = parser.parse_args()
if not 0.1 <= args.delay <= 5:
    parser.error("delay must be 0.1–5 seconds")
counts = Counter()
for _ in range(args.requests):
    try:
        with urlopen("http://127.0.0.1:8080/work", timeout=2) as response:
            counts[response.status] += 1
    except HTTPError as response:
        counts[response.code] += 1
    except URLError:
        counts["connection_error"] += 1
    time.sleep(args.delay)
print(dict(counts))
