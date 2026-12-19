import json
import threading
import unittest
from urllib.error import HTTPError
from urllib.request import urlopen
from model import ROOT, advisory, evaluate, predict, read_json, train, validate_advisory
from server import make_server


class ModelTests(unittest.TestCase):
    def setUp(self):
        self.data = read_json(ROOT / "dataset.json")
        self.model = train(self.data["train"])

    def test_reproducible_model(self):
        self.assertEqual(self.model, read_json(ROOT / "model.json"))

    def test_held_out_quality_gate(self):
        self.assertGreaterEqual(evaluate(self.model, self.data["evaluation"])["accuracy"], 0.75)

    def test_unknown_is_reviewed(self):
        self.assertEqual(predict(self.model, "unrecognized gibberish")["label"], "unknown")

    def test_advisory_accepts_grounded_and_rejects_invented_output(self):
        result = predict(self.model, "mysql query lock")
        good = advisory(result)
        self.assertTrue(validate_advisory(good, result))
        self.assertFalse(validate_advisory({**good, "human_review": False}, result))
        self.assertFalse(validate_advisory({**good, "checks": ["Automatically restart production."]}, result))
        self.assertFalse(validate_advisory({**good, "evidence": ["unsupported"]}, result))
        self.assertFalse(validate_advisory({**good, "evidence": []}, result))


class ServiceTests(unittest.TestCase):
    def setUp(self):
        self.server = make_server(fail_every=3)
        self.worker = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.worker.start()
        self.url = f"http://127.0.0.1:{self.server.server_port}"

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.worker.join()

    def fetch(self, endpoint):
        try:
            with urlopen(self.url + endpoint, timeout=3) as response:
                return response.status, response.read().decode()
        except HTTPError as response:
            return response.code, response.read().decode()

    def test_readiness_and_fault_metrics(self):
        self.assertEqual(self.fetch("/readyz")[0], 200)
        self.assertEqual([self.fetch("/work")[0] for _ in range(6)], [200, 200, 503, 200, 200, 503])
        text = self.fetch("/metrics")[1]
        self.assertIn('status="200"} 4', text)
        self.assertIn('status="503"} 2', text)
        self.assertIn("lab_work_duration_seconds_count 6", text)
        self.assertEqual(self.fetch("/healthz")[0], 200)

    def test_prediction_and_input_bounds(self):
        status, body = self.fetch("/predict?text=mysql+query+lock")
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(body)["classification"], "database")
        self.assertEqual(self.fetch("/predict?text=")[0], 400)
        self.assertEqual(self.fetch("/predict?text=" + "x" * 513)[0], 400)
        self.assertEqual(self.fetch("/missing")[0], 404)


if __name__ == "__main__":
    unittest.main()
