import argparse, json, os
from engine import Detector, correlate, Sample
from scenarios import generate, CASES
from governance import Ledger

def main():
    p=argparse.ArgumentParser(description="AIOps incident intelligence")
    p.add_argument("--db",default="incidents.db")
    sub=p.add_subparsers(dest="command",required=True)
    demo=sub.add_parser("demo")
    demo.add_argument("--scenario",choices=CASES,default="database")
    demo.add_argument("--propose",action="store_true")
    ingest=sub.add_parser("analyze")
    ingest.add_argument("baseline"); ingest.add_argument("telemetry")
    ingest.add_argument("--propose",action="store_true")
    a=sub.add_parser("approve"); a.add_argument("id")
    e=sub.add_parser("execute"); e.add_argument("id"); e.add_argument("--live",action="store_true")
    status=sub.add_parser("status"); status.add_argument("id")
    args=p.parse_args()
    if args.command=="approve":
        import getpass
        Ledger(args.db).approve(args.id,getpass.getpass("Approval token: "))
        print("Approved")
    elif args.command=="execute":
        print(Ledger(args.db).execute(args.id,args.live))
    elif args.command=="status":
        print(json.dumps(Ledger(args.db).status(args.id),indent=2))
    else:
        if args.command=="demo":
            baseline=list(generate(seed=42))
            samples=list(generate(seed=12,scenario=args.scenario,points=55))
        else:
            def load(path):
                with open(path) as f: return [Sample(**json.loads(line)) for line in f if line.strip()]
            baseline,samples=load(args.baseline),load(args.telemetry)
        alerts=Detector().fit(baseline).detect(samples)
        ranked=correlate(alerts)
        print(json.dumps({"alerts":alerts,"root_cause_candidates":ranked},indent=2))
        if args.propose:
            try:
                id,token=Ledger(args.db).propose(ranked)
                print(f"Incident: {id}\nOne-time approval token (expires in 10 minutes): {token}")
            except ValueError as error: print(f"No remediation plan: {error}")

if __name__=="__main__": main()
