# Local platform engineering lab

> This directory preserves the original portfolio version. For current code, tests and setup instructions, see [platform-engineering](https://github.com/ppsudipta/platform-engineering).

A connected, disposable engineering lab for a synthetic Python HTTP service. It combines a tested incident classifier and human-reviewed advisory gate, container security, Kubernetes delivery configuration, GitOps and observability. No AWS resources, paid AI APIs, credentials or externally accessible service are needed. The Docker, Kubernetes and Grafana paths require your local runtime and internet for images; no claim is made that those have already run.

## Verified offline

From this directory (Python 3.10+; standard library only):

```sh
python3 model.py train
python3 model.py evaluate
python3 -m unittest discover -s tests -v
python3 server.py
# In another terminal:
curl http://127.0.0.1:8080/healthz
curl 'http://127.0.0.1:8080/predict?text=mysql+query+lock'
curl http://127.0.0.1:8080/metrics
```

The six tests exercise actual localhost requests, deterministic injected failures, counter exposition, input bounds, reproducible model artifacts, the held-out evaluation gate and rejection of fabricated/unsafe advisory content. The original toy dataset has 12 training and 8 held-out synthetic examples. Its current 8/8 result is a sanity check, not generalizable model accuracy or a production claim. Unknown text is routed to human review. Model training emits a SHA-256 fingerprint; the committed artifact can be rebuilt and compared.

## 1. Observe a controlled failure (Docker Compose)

```sh
export GRAFANA_ADMIN_PASSWORD="$(python3 -c 'import secrets; print(secrets.token_urlsafe(24))')"
docker compose up -d --build
python3 traffic.py --requests 60
# Recreate only the app with every third work request failing:
FAIL_EVERY=3 docker compose up -d --force-recreate app
python3 traffic.py --requests 90
# Restore the healthy configuration and generate another sample:
FAIL_EVERY=0 docker compose up -d --force-recreate app
python3 traffic.py --requests 60
docker compose down
unset GRAFANA_ADMIN_PASSWORD
```

Open Grafana at http://127.0.0.1:3000 (user admin, password from your environment) and Prometheus at http://127.0.0.1:9090. Grafana provisions request rate, 5xx ratio, internal handler duration and scrape health. Prometheus evaluates a short-window demo alert; it does not page anyone. The alert requires sufficient sample volume and takes time to fire or clear. Histograms measure handler work, not client latency. Ports bind to loopback only. Use synthetic input, never real credentials or customer logs.

## 2. Build and deploy locally

Requires Docker, kind and kubectl configured for a disposable cluster.

```sh
kind create cluster --name portfolio-lab
kubectl config use-context kind-portfolio-lab
docker build -t portfolio-ops:local .
kind load docker-image portfolio-ops:local --name portfolio-lab
kubectl create namespace ops-lab
kubectl -n ops-lab apply -f k8s/platform.yaml
kubectl -n ops-lab rollout status deployment/platform-lab
kubectl -n ops-lab port-forward svc/platform-lab 8080:8080
# Use a second shell for traffic.py. Stop port-forward before changing releases.
kubectl -n ops-lab set env deployment/platform-lab FAIL_EVERY=3
kubectl -n ops-lab rollout status deployment/platform-lab
kubectl -n ops-lab rollout undo deployment/platform-lab
kubectl -n ops-lab rollout status deployment/platform-lab
# Inspect the workload and repeat a healthy request sample before concluding recovery.
kind delete cluster --name portfolio-lab
```

The workload uses requests/limits, probes, a disruption budget, non-root execution, dropped capabilities and a read-only root filesystem. The deployment runs two replicas; the service-level failure ratio is approximate because each replica has an independent counter. The separate Compose configuration is the monitoring exercise; no claim of integrated Kubernetes monitoring is made. Before using a shared cluster, add ingress/TLS, managed identity, secret and network policy enforcement, digest pinning and runtime policies.

## 3. Optional local GitOps

Install Argo CD only in your disposable kind cluster following its official installation guide. Load the local image into kind first. Run `kubectl apply -f gitops/application.yaml`; after these files are merged into main, inspect the desired diff and manually sync the named application in Argo CD. Auto-sync and auto-prune are deliberately disabled. Revert Git changes rather than relying on an imperative rollback when Argo CD reconciles a Git-managed deployment. No registry push or external cluster is configured. Delete the disposable cluster when done.

## 4. DevSecOps CI and AI delivery

The repository workflow runs the offline tests, rebuilds and compares the model artifact, performs a container build, checks Prometheus configuration and scans the local image for high and critical vulnerabilities with Trivy. A failed security check is a release blocker, not a result to hide. Base and monitoring images are versioned examples, not permanent security guarantees; review upstream patches and pin verified digests for shared deployments. A local build requires Docker and image pulls.

The advisory validator tests an LLMOps-style output contract against evidence and a narrow set of human-reviewed checks. It currently accepts deterministic fixtures only; it does **not** run a real generative model or establish LLM quality. A future local model adapter can submit parsed JSON to this validator after separate safety, privacy and evaluation work. No automatic remediation occurs.

References: [Prometheus rules](https://prometheus.io/docs/prometheus/latest/configuration/alerting_rules/), [Grafana provisioning](https://grafana.com/docs/grafana/latest/administration/provisioning/), [Argo CD getting started](https://argo-cd.readthedocs.io/en/stable/getting_started/).

## Evidence boundary

Offline Python and HTTP tests were run. Docker/Compose, Kubernetes, Argo CD, Prometheus/Grafana runtime, security scan and hosted CI results depend on the user's or CI environment; none is represented as already verified. No production performance, uptime, employer responsibility or cloud certification is inferred from this project.
