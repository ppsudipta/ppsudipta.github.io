"""Deterministic synthetic telemetry; no real user or production data."""
import random
from engine import Sample, DEPENDENCIES

BASE = {"gateway":(70,.01,.30,4),"checkout":(100,.015,.35,6),
        "database":(45,.005,.25,3),"payments":(95,.01,.30,4)}
CASES = ("healthy","database","payments","checkout","transient")

def generate(seed=1, scenario="healthy", points=150, onset=20):
    if scenario not in CASES: raise ValueError("Unknown scenario")
    rng = random.Random(seed)
    for tick in range(points):
        for name, base in BASE.items():
            v = [max(0,b+rng.gauss(0,s)) for b,s in zip(base,(5,.002,.025,1))]
            root = scenario if scenario in DEPENDENCIES else "database"
            delays = {root:0}
            for _ in DEPENDENCIES:
                for upstream,deps in DEPENDENCIES.items():
                    if upstream not in delays and any(d in delays for d in deps):
                        delays[upstream] = 2+min(delays[d] for d in deps if d in delays)
            failed = scenario!="healthy" and name in delays and tick>=onset+delays[name]
            if scenario=="transient": failed = failed and tick==onset+delays[name]
            if failed:
                v[0] += 230 if name==root else 130
                v[1] += .18 if name==root else .1
                v[2] = min(1,v[2]+.4)
                v[3] += 35 if name==root else 12
            yield Sample(name,tick,*v)
