"""Held-out seeded benchmark; synthetic results are not field accuracy."""
import json
from engine import Detector,correlate
from scenarios import generate,CASES

def evaluate():
    detector=Detector().fit(list(generate(seed=42)))
    totals={"incidents":0,"detected":0,"top1_correct":0,"negative_cases":0,"false_alarms":0}
    delays=[]
    for case in CASES:
        for seed in range(100,110):
            alerts=detector.detect(list(generate(seed,case,points=55)))
            rank=correlate(alerts)
            if case in ("healthy","transient"):
                totals["negative_cases"]+=1
                totals["false_alarms"]+=bool(alerts)
            else:
                totals["incidents"]+=1
                totals["detected"]+=bool(alerts)
                totals["top1_correct"]+=bool(rank and rank[0]["service"]==case)
                root=[a for a in alerts if a["service"]==case]
                if root: delays.append(root[0]["confirmed"]-20)
    totals["mean_root_detection_ticks"]=sum(delays)/len(delays) if delays else None
    return totals

if __name__=="__main__":
    print(json.dumps(evaluate(),indent=2))
