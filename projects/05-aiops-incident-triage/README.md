# AIOps incident triage — local-first engineering lab

> This directory preserves the original portfolio version. For current code, tests and setup instructions, see [aiops-incident-triage](https://github.com/ppsudipta/aiops-incident-triage).

An independent, **advisory-only** incident triage implementation. It ranks evidence from synthetic/test logs with deterministic rules and optionally asks Amazon Bedrock for a short summary of derived signals. It never executes a shell command, changes infrastructure, or automatically remediates anything.

## System design

```text
Synthetic terminal / Kubernetes / CloudWatch logs
          |
          v
Bounded input + basic credential redaction
          |
          v
Deterministic signal classification + ranked evidence
          |
          +--> local JSON / browser demonstration (no cloud calls)
          |
          +--> optional AWS Lambda -> Bedrock Converse (derived signals only)
                                         |
                                         v
                                   human review
```

The Python entry point supports manual Lambda events and bounded CloudWatch Logs subscription envelopes. The Terraform example provisions an IAM-invoked Lambda and short-retention log group, **not a public API or automatic subscription**. No infrastructure deployment or paid model invocation has been performed for this lab.

## Run offline (Python 3.10+)

```bash
git clone https://github.com/ppsudipta/aiops-incident-triage.git
cd aiops-incident-triage
python3 aiops_triage.py samples/rollout.log
python3 -m unittest discover -s tests -v
# Optional browser-engine logic tests with Node.js 18+
node --test tests/test_browser.js
```

Try changing the sample to introduce a database lock wait, DNS timeout, or resource pressure. Severity and error percentages are explicitly heuristic, not a service-level objective or confirmed root cause. Local verification passed 13 Python unit tests and 3 Node.js test groups. The tests verify known signal matching, ranking, input bounds, redaction, CloudWatch decoding, optional model opt-in, derived-only model input, and graceful fallback.

## Optional AWS Lambda practice

You are responsible for the AWS account, permissions and possible charges. Review the plan in a disposable lab account; do not use production logs or production credentials.

```bash
cd terraform
terraform init
terraform fmt -check
terraform validate
terraform plan
# Only after review, and if you choose to provision resources:
terraform apply
```

The default deployment does not grant model invocation or automatically ingest logs. To test using the AWS CLI from the project folder:

```bash
aws lambda invoke --region us-west-2 \
  --function-name aiops-incident-triage-lab \
  --cli-binary-format raw-in-base64-out \
  --payload file://example_event.json response.json
cat response.json
```

Delete your disposable resources when finished: `terraform destroy`. Terraform configuration has been reviewed in source; cloud deployment and provider validation require your environment.

## Optional Bedrock advisory

Choose a Converse-compatible foundation model available in your Region, confirm access and pricing, and supply its exact model ID and ARN. If using Terraform, set `enable_bedrock=true`, `bedrock_model_id`, and `bedrock_model_arn` in local variables; plan and review the least-privilege policy before applying. The optional Bedrock path is additionally gated by an explicit event flag (`use_bedrock: true`). No model is selected automatically.

For local invocation, with authorized AWS credentials and Boto3 installed:

```bash
python3 -m pip install boto3
export BEDROCK_ENABLED=true
export BEDROCK_MODEL_ID='your-reviewed-model-id'
python3 aiops_triage.py samples/rollout.log --bedrock
```

The browser demo never contacts AWS or sends logs anywhere. Bedrock receives counts, predefined signal labels, and checks—not raw logs or evidence excerpts. Model output is advisory and unverified. Model errors return the deterministic result without exposing provider error details. The basic redaction patterns are not a complete DLP solution, so use synthetic or approved sanitized input only.

References: [Bedrock Converse API](https://docs.aws.amazon.com/bedrock/latest/APIReference/API_runtime_Converse.html), [Boto3 Converse example](https://docs.aws.amazon.com/bedrock/latest/userguide/getting-started-api-ex-python.html), and [Lambda CloudWatch logs](https://docs.aws.amazon.com/lambda/latest/dg/monitoring-cloudwatchlogs.html).

## Engineering trade-offs and limitations

- Fixed, inspectable signal rules improve repeatability but may miss unknown incidents, negations or unusual log formats.
- The severity heuristic is intentionally not a real incident severity, SLO or RCA.
- Evidence excerpts are capped, with basic credential and email redaction. Never submit secrets.
- The browser implements the same signal categories for a useful standalone demo; its results are introductory, not a replacement for the Python tests.
- Model evaluation is currently limited to mocked request/response behavior. Actual model quality and cost evaluation require controlled, user-approved AWS tests.
- Planned extensions: labeled evaluation corpus, precision/recall reporting, authenticated ingestion, robust privacy review, human-approved incident workflow and traceability.
