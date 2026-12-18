import base64
import gzip
import json
import os
import unittest
from unittest.mock import Mock, patch
from aiops_triage import analyze_logs, cloudwatch_text, bedrock_advice, lambda_handler

class TriageTests(unittest.TestCase):
    def test_rollout(self):
        result = analyze_logs("INFO rollout started\nERROR readiness probe failed\nERROR CrashLoopBackOff")
        self.assertEqual(result["signals"][0]["id"], "kubernetes_rollout")
        self.assertEqual(result["severity"], "high")
        self.assertEqual(result["total_lines"], 3)
    def test_database(self):
        result = analyze_logs("WARNING lock wait timeout\nERROR too many connections")
        self.assertEqual(result["signals"][0]["id"], "database_contention")
    def test_network(self):
        self.assertEqual(analyze_logs("ERROR DNS timeout")["signals"][0]["id"], "network_egress")
    def test_resources(self):
        self.assertEqual(analyze_logs("INFO OOMKilled")["signals"][0]["id"], "resource_pressure")
    def test_healthy_and_unknown(self):
        self.assertEqual(analyze_logs("INFO backup completed")["severity"], "no_signal")
        self.assertEqual(analyze_logs("ERROR unusual event")["severity"], "investigate")
        self.assertEqual(analyze_logs("ERROR unusual event")["signals"], [])
    def test_multiple_rules_ranked(self):
        data = "ERROR no route to host\nERROR DNS timeout\nWARNING lock wait timeout"
        self.assertEqual([s["id"] for s in analyze_logs(data)["signals"]], ["network_egress", "database_contention"])
    def test_redaction(self):
        result = analyze_logs("ERROR readiness probe failed token=secret123 alice@example.com Authorization: Bearer abc.def")
        evidence = result["signals"][0]["evidence"][0]["excerpt"]
        for raw in ["secret123", "alice@example.com", "abc.def"]:
            self.assertNotIn(raw, evidence)
        self.assertIn("REDACTED", evidence)
    def test_bounds(self):
        for invalid in ("", " ", "x" * 25001, "\n".join(["INFO"] * 501), None):
            with self.subTest(invalid=type(invalid).__name__):
                with self.assertRaises(ValueError):
                    analyze_logs(invalid)
    def test_cloudwatch_event(self):
        payload = {"messageType": "DATA_MESSAGE", "logEvents": [{"message": "ERROR lock wait timeout"}]}
        encoded = base64.b64encode(gzip.compress(json.dumps(payload).encode())).decode()
        envelope = {"awslogs": {"data": encoded}}
        self.assertEqual(cloudwatch_text(envelope), "ERROR lock wait timeout")
        self.assertEqual(lambda_handler(envelope)["signals"][0]["id"], "database_contention")
    def test_cloudwatch_control_and_invalid(self):
        encoded = base64.b64encode(gzip.compress(b'{"messageType":"CONTROL_MESSAGE"}')).decode()
        self.assertEqual(lambda_handler({"awslogs": {"data": encoded}})["status"], "control_message_ignored")
        with self.assertRaises(ValueError):
            cloudwatch_text({"awslogs": {"data": "not-base64"}})
    def test_bedrock_derived_only(self):
        result = analyze_logs("ERROR readiness probe failed raw_application_note_xyz token=secretxyz")
        client = Mock()
        client.converse.return_value = {"output": {"message": {"content": [{"text": "Inspect readiness."}]}}}
        self.assertEqual(bedrock_advice(result, "test-model", client), "Inspect readiness.")
        request = json.dumps(client.converse.call_args.kwargs)
        self.assertNotIn("raw_application_note_xyz", request)
        self.assertNotIn("secretxyz", request)
        self.assertIn("kubernetes_rollout", request)
    def test_bedrock_dual_opt_in(self):
        with patch.dict(os.environ, {"BEDROCK_ENABLED": "false", "BEDROCK_MODEL_ID": "test-model"}, clear=True):
            with patch("aiops_triage.bedrock_advice") as call:
                self.assertEqual(lambda_handler({"log_text": "INFO ok", "use_bedrock": True})["bedrock"]["status"], "not_configured")
                call.assert_not_called()
        with patch.dict(os.environ, {"BEDROCK_ENABLED": "true", "BEDROCK_MODEL_ID": "test-model"}, clear=True):
            with patch("aiops_triage.bedrock_advice", return_value="Review metrics.") as call:
                self.assertEqual(lambda_handler({"log_text": "INFO ok"})["bedrock"]["status"], "disabled")
                call.assert_not_called()
                self.assertEqual(lambda_handler({"log_text": "INFO ok", "use_bedrock": True})["bedrock"]["status"], "advisory")
                call.assert_called_once()
    def test_provider_failure_preserves_rules(self):
        with patch.dict(os.environ, {"BEDROCK_ENABLED": "true", "BEDROCK_MODEL_ID": "test-model"}, clear=True):
            with patch("aiops_triage.bedrock_advice", side_effect=RuntimeError("provider unavailable")):
                result = lambda_handler({"log_text": "ERROR DNS timeout", "use_bedrock": True})
                self.assertEqual(result["bedrock"]["status"], "unavailable")
                self.assertEqual(result["signals"][0]["id"], "network_egress")

if __name__ == "__main__":
    unittest.main()
