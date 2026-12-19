# SentinelOps — ML-powered incident intelligence & controlled remediation

> This directory preserves the original portfolio version. For current code, tests and setup instructions, see [sentinelops](https://github.com/ppsudipta/sentinelops).

Independent engineering project by Sudipta Patra. A local-first AIOps reference implementation that turns time-series telemetry into ranked incident hypotheses and a tightly constrained, human-approved Kubernetes workflow. No paid cloud account or LLM API is required.

## Architecture

```mermaid
flowchart LR
    P[Prometheus range queries] --> V[Schema and sampling validation]
    S[Synthetic incident generator] --> V
    V --> M[Per-service Isolation Forest]
    H[Separate healthy baseline] --> M
    M --> F[Robust deviation and persistence gate]
    F --> R[Dependency graph and temporal correlation]
    R --> Q[Ranked hypotheses and evidence]
    Q --> A[SQLite proposal and audit ledger]
    A --> G{One-time human approval}
    G -->|Approved| D[Dry-run by default]
    G -->|Explicit live flag| K[Allowlisted kind deployment restart]
    K --> T[Check rollout status]
```

Service topology: gateway calls checkout; checkout calls payments and database. The detector learns each service's multivariate normal behavior, and suppresses single-sample spikes. Correlation uses upstream dependency reachability, onset ordering, downstream impact and anomaly severity. Scores are rankings, not calibrated probabilities or causal proof.

## Quick start

Python 3.12 recommended. On macOS or Linux:

```sh
git clone https://github.com/ppsudipta/sentinelops.git
cd sentinelops
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python cli.py demo --scenario database
python evaluate.py
python -m unittest discover -s tests -v
```

Other scenarios: healthy, transient, checkout and payments. A database incident can affect checkout and the gateway; database actions are never auto-approved. The CLI reports individual alerts and ranked root-cause candidates as JSON.

### Repeatable evidence

The held-out synthetic benchmark uses 10 seeds per scenario, separate from the training seed. Local run results: 30/30 injected persistent incidents detected, 30/30 top-ranked root candidates matched the injected root, 0/20 negative cases produced alerts, and mean root confirmation delay was 2 sample ticks. All nine unit tests passed locally. These are results from engineered scenarios with obvious separation, **not** production accuracy, MTTR or field reliability claims.

## Controlled remediation

```sh
python cli.py demo --scenario checkout --propose
# Copy the incident ID; the token is printed once, expires after 10 minutes.
python cli.py approve INCIDENT_ID
# Enter the token at the hidden prompt.
python cli.py execute INCIDENT_ID
```

The default is dry-run and never invokes kubectl. The ledger prevents reuse, requires explicit approval, records transitions and rejects database/gateway targets. The token is stored as a hash. It demonstrates a local workflow, not independent reviewer authentication: production requires SSO, reviewer separation, RBAC, tamper-evident audit storage and a distributed action lease. Run the CLI and database from a trusted local directory only.

Optional live walkthrough (disposable cluster, no production access):

```sh
kind create cluster --name aiops-lab
kubectl --context kind-aiops-lab apply -f deploy/lab.yaml
kubectl --context kind-aiops-lab -n aiops-lab rollout status deployment/checkout
python cli.py demo --scenario checkout --propose
python cli.py approve INCIDENT_ID
python cli.py execute INCIDENT_ID --live
kind delete cluster --name aiops-lab
```

The live executor invokes fixed kubectl arguments without a shell. It only allows checkout/payments in the kind-aiops-lab context and aiops-lab namespace. The supplied manifests are minimal placeholder workloads, not a microservice simulation, and the injected telemetry is not connected to them. A completed rollout does not prove service recovery; check application SLOs independently. On timeout/error it records NEEDS_REVIEW rather than blindly retrying. Live Kubernetes execution was tested with a mocked subprocess, not a running cluster.

## Prometheus data adapter

The read-only collector expects recording rules named aiops_latency_ms, aiops_error_ratio, aiops_cpu_ratio and aiops_queue_depth with the same single service label for each of gateway, checkout, database and payments. Configure these recording rules for your own instrumentation and ensure their units match. The adapter rejects incomplete ranges, duplicate series and invalid values; use one aligned sample interval for healthy baseline and incident windows.

```sh
python collect.py --start BASELINE_START_EPOCH --end BASELINE_END_EPOCH --step 30 > baseline.jsonl
python collect.py --start INCIDENT_START_EPOCH --end INCIDENT_END_EPOCH --step 30 > incident.jsonl
python cli.py analyze baseline.jsonl incident.jsonl
```

The adapter is implementation code, but no live Prometheus endpoint was provided. Do not put customer telemetry, credentials or the SQLite ledger into Git. No external AI service receives telemetry.

## Engineering decisions and limitations

- Isolation Forest is unsupervised; robust per-feature floors suppress meaningless deviations. Baseline must contain at least 40 samples for each observed service.
- A three-sample persistence rule filters noise; delayed detection is an explicit tradeoff. Graph ranking is a hypothesis, not causal identification.
- Prometheus adapter is batch-oriented; a production ingestion layer would need streaming, late-event handling, missing-data policy and drift monitoring.
- SQLite records state and transitions; a process crash in RUNNING needs human reconciliation. No arbitrary commands or automatic retries.
- Before a real deployment, validate model drift, false alarms, blast radius, rollout health and SLOs against representative data; restrict cluster identity and use policy review.
- Container and live cluster execution are optional, not verified here. The project is a reproducible portfolio lab, not employer experience.

## Project files

| File | Purpose |
|---|---|
| engine.py | Model training, evidence extraction and graph ranking |
| scenarios.py | Deterministic telemetry and dependency failure injection |
| collect.py | Prometheus range query adapter |
| governance.py | Approval, persistence and bounded executor |
| cli.py | Analyze, propose, approve and execute |
| evaluate.py | Held-out synthetic benchmark |
| tests/ | Offline behavior and safety tests |
| deploy/lab.yaml | Disposable Kubernetes targets |
| Dockerfile | Non-root local analysis container |
