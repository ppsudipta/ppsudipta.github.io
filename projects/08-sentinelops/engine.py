"""Dependency-aware AIOps engine. Higher values of each metric are worse."""
from dataclasses import dataclass, asdict
from statistics import median
from collections import defaultdict
import math
import numpy as np
from sklearn.ensemble import IsolationForest

METRICS = ("latency_ms", "error_ratio", "cpu_ratio", "queue_depth")
FLOORS = np.array([10., .005, .05, 2.])
DEPENDENCIES = {"gateway": ("checkout",), "checkout": ("database", "payments"), "database": (), "payments": ()}

@dataclass(frozen=True)
class Sample:
    service: str
    tick: int
    latency_ms: float
    error_ratio: float
    cpu_ratio: float
    queue_depth: float

    def vector(self):
        values = np.array([getattr(self, m) for m in METRICS], dtype=float)
        if not np.isfinite(values).all() or (values < 0).any() or (values[1:3] > 1).any():
            raise ValueError("Invalid telemetry")
        return values

class Detector:
    """Train per-service Isolation Forests on a separate healthy baseline."""
    def fit(self, baseline):
        groups = defaultdict(list)
        for row in baseline:
            groups[row.service].append(row.vector())
        self.models = {}
        for service, rows in groups.items():
            if len(rows) < 40:
                raise ValueError(f"Insufficient baseline for {service}")
            x = np.array(rows)
            center = np.median(x, axis=0)
            scale = np.maximum(1.4826*np.median(abs(x-center), axis=0), FLOORS)
            z = (x-center)/scale
            model = IsolationForest(n_estimators=120, contamination=.025, random_state=42, n_jobs=1).fit(z)
            self.models[service] = center, scale, model
        return self

    def detect(self, samples, persistence=3):
        if not 2 <= persistence <= 10:
            raise ValueError("Persistence must be 2–10")
        groups = defaultdict(list)
        for row in samples:
            if row.service not in self.models:
                raise ValueError(f"Unknown service: {row.service}")
            groups[row.service].append(row)
        alerts = []
        for service, rows in groups.items():
            center, scale, model = self.models[service]
            ordered = sorted(rows, key=lambda row: row.tick)
            if len({row.tick for row in ordered}) != len(ordered):
                raise ValueError("Duplicate samples")
            z = (np.array([row.vector() for row in ordered])-center)/scale
            odd = model.decision_function(z) < 0
            # Require persistence and a materially worse metric; a low-load
            # outlier or one isolated spike must not trigger an incident.
            flags = odd & (z.max(axis=1) >= 4)
            streak = 0
            for i, row in enumerate(ordered):
                if i and row.tick != ordered[i-1].tick+1:
                    streak = 0
                streak = streak+1 if flags[i] else 0
                if streak == persistence:
                    window = z[i-persistence+1:i+1]
                    evidence = {m: round(float(v), 2) for m,v in zip(METRICS, np.median(window, axis=0)) if v >= 4}
                    alerts.append({"service":service, "onset":ordered[i-persistence+1].tick,
                                   "confirmed":row.tick,"evidence_z":evidence,
                                   "severity":round(float(np.maximum(window,0).max()),2)})
        return sorted(alerts,key=lambda a:(a["onset"],a["service"]))

def ancestors(service, graph):
    seen, remaining = set(), list(graph.get(service, ()))
    while remaining:
        node = remaining.pop()
        if node not in seen and node != service:
            seen.add(node)
            remaining.extend(graph.get(node, ()))
    return seen

def correlate(alerts, graph=DEPENDENCIES, window=6):
    """Rank related upstream candidates, rather than declaring causal certainty."""
    if not alerts:
        return []
    candidates = []
    for a in alerts:
        related = [b for b in alerts if b["service"]!=a["service"] and
                   a["service"] in ancestors(b["service"], graph) and
                   a["onset"] <= b["onset"] <= a["onset"]+window]
        # Prefer a candidate with temporally consistent downstream impact.
        score = 4*len({b["service"] for b in related})+min(a["severity"]/10,3)
        candidates.append({"service":a["service"],"score":round(score,2),
             "onset":a["onset"],"evidence_z":a["evidence_z"],
             "impacted":sorted({b["service"] for b in related})})
    return sorted(candidates,key=lambda a:(-a["score"],a["onset"],a["service"]))
