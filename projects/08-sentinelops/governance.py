"""Durable approval state machine. No shell evaluation, no automatic execution."""
import json, sqlite3, hashlib, secrets, hmac, time, subprocess

TARGETS = {"checkout":"checkout", "payments":"payments"}
NAMESPACE = "aiops-lab"
CONTEXT = "kind-aiops-lab"

class Ledger:
    def __init__(self,path):
        self.db = sqlite3.connect(path)
        self.db.execute("CREATE TABLE IF NOT EXISTS incidents(id TEXT PRIMARY KEY, plan TEXT, state TEXT, token TEXT, expires REAL)")
        self.db.execute("CREATE TABLE IF NOT EXISTS audit(id TEXT, ts REAL, event TEXT)")
        self.db.commit()

    def propose(self, ranked):
        if not ranked: raise ValueError("No incident")
        a=ranked[0]
        service=a["service"]
        # Database and gateway are never restart targets.
        if service not in TARGETS or not a["evidence_z"]:
            raise ValueError("Manual investigation only")
        plan={"service":service,"deployment":TARGETS[service],"evidence":a,
              "action":"rollout_restart","context":CONTEXT,"namespace":NAMESPACE}
        serialized=json.dumps(plan,sort_keys=True)
        id=secrets.token_hex(12)
        token=secrets.token_urlsafe(24)
        digest=hashlib.sha256(token.encode()).hexdigest()
        with self.db:
            self.db.execute("INSERT INTO incidents VALUES (?,?,?,?,?)",(id,serialized,"PROPOSED",digest,time.time()+600))
            self.db.execute("INSERT INTO audit VALUES (?,?,?)",(id,time.time(),"PROPOSED"))
        return id,token

    def approve(self,id,token):
        with self.db:
            row=self.db.execute("SELECT token,expires FROM incidents WHERE id=? AND state='PROPOSED'",(id,)).fetchone()
            if not row or row[1]<time.time() or not hmac.compare_digest(row[0],hashlib.sha256(token.encode()).hexdigest()):
                raise ValueError("Invalid/expired approval")
            changed=self.db.execute("UPDATE incidents SET state='APPROVED', token='' WHERE id=? AND state='PROPOSED'",(id,)).rowcount
            if changed!=1: raise ValueError("Already consumed")
            self.db.execute("INSERT INTO audit VALUES (?,?,?)",(id,time.time(),"APPROVED"))

    def execute(self,id,live=False,runner=subprocess.run):
        with self.db:
            row=self.db.execute("SELECT plan FROM incidents WHERE id=? AND state='APPROVED' AND expires>=?",(id,time.time())).fetchone()
            if not row: raise ValueError("Not approved or expired")
            p=json.loads(row[0])
            if (p.get("service") not in TARGETS or TARGETS[p["service"]]!=p.get("deployment")
                or p.get("action")!="rollout_restart" or p.get("context")!=CONTEXT or p.get("namespace")!=NAMESPACE):
                raise ValueError("Policy violation")
            if self.db.execute("UPDATE incidents SET state='RUNNING' WHERE id=? AND state='APPROVED'",(id,)).rowcount!=1:
                raise ValueError("Already consumed")
            self.db.execute("INSERT INTO audit VALUES (?,?,?)",(id,time.time(),"RUNNING"))
        base=["kubectl","--context",CONTEXT,"-n",NAMESPACE]
        target="deployment/"+p["deployment"]
        result="DRY_RUN"
        try:
            if live:
                runner(base+["get",target],check=True,timeout=20)
                runner(base+["rollout","restart",target],check=True,timeout=30)
                runner(base+["rollout","status",target,"--timeout=90s"],check=True,timeout=100)
                result="ROLLOUT_COMPLETE"
        except (subprocess.SubprocessError,OSError):
            result="NEEDS_REVIEW"
        finally:
            with self.db:
                self.db.execute("UPDATE incidents SET state=? WHERE id=?",(result,id))
                self.db.execute("INSERT INTO audit VALUES (?,?,?)",(id,time.time(),result))
        return result

    def status(self,id):
        row=self.db.execute("SELECT plan,state,expires FROM incidents WHERE id=?",(id,)).fetchone()
        if not row: raise ValueError("Unknown incident")
        events=self.db.execute("SELECT ts,event FROM audit WHERE id=? ORDER BY rowid",(id,)).fetchall()
        return {"id":id,"plan":json.loads(row[0]),"state":row[1],"expires":row[2],
                "events":[{"timestamp":ts,"event":event} for ts,event in events]}
