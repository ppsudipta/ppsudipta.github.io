"""Convert aligned Prometheus range-query results to JSONL.

Input recording rules must expose these four metrics with a single service label.
The collector refuses missing/duplicate samples rather than silently imputing.
"""
import argparse,json
from urllib.parse import urlencode
from urllib.request import urlopen
from engine import METRICS,Sample,DEPENDENCIES

def collect(url,start,end,step):
    if step<=0 or end<start or (end-start)//step>10000:
        raise ValueError("Invalid or oversized range")
    rows={}
    for metric in METRICS:
        query=urlencode({"query":"aiops_"+metric,"start":start,"end":end,"step":step})
        with urlopen(url.rstrip("/")+"/api/v1/query_range?"+query,timeout=20) as response:
            result=json.load(response)
        if result.get("status")!="success" or result["data"]["resultType"]!="matrix":
            raise ValueError("Expected Prometheus matrix")
        for series in result["data"]["result"]:
            service=series["metric"].get("service")
            if service not in DEPENDENCIES: continue
            for ts,value in series["values"]:
                tick=(float(ts)-start)/step
                if not tick.is_integer() or not 0<=tick<=(end-start)//step:
                    raise ValueError("Unaligned sample timestamp")
                key=(service,int(tick))
                row=rows.setdefault(key,{"service":service,"tick":int(tick)})
                if metric in row: raise ValueError("Duplicate metric series")
                row[metric]=float(value)
    expected={(s,t) for s in DEPENDENCIES for t in range((end-start)//step+1)}
    if set(rows)!=expected: raise ValueError("Incomplete service/time coverage")
    for key in sorted(rows):
        row=Sample(**rows[key]); row.vector()
        yield rows[key]

if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("--url",default="http://127.0.0.1:9090")
    p.add_argument("--start",type=int,required=True); p.add_argument("--end",type=int,required=True)
    p.add_argument("--step",type=int,default=30)
    a=p.parse_args()
    for row in list(collect(a.url,a.start,a.end,a.step)): print(json.dumps(row))
