import unittest,tempfile,subprocess
from unittest.mock import Mock
from engine import Detector,correlate,Sample
from scenarios import generate
from governance import Ledger
class EngineTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.detector=Detector().fit(list(generate(seed=42)))
    def rank(self,scenario):
        return correlate(self.detector.detect(list(generate(101,scenario,55))))
    def test_roots(self):
        for case in ("database","checkout","payments"):
            self.assertEqual(self.rank(case)[0]["service"],case)
    def test_healthy(self): self.assertFalse(self.rank("healthy"))
    def test_transient(self): self.assertFalse(self.rank("transient"))
    def test_invalid(self):
        with self.assertRaises(ValueError): Sample("checkout",0,10,2,.4,1).vector()
    def test_duplicate(self):
        row=next(generate())
        with self.assertRaises(ValueError): self.detector.detect([row,row])
    def test_ledger(self):
        with tempfile.TemporaryDirectory() as d:
            l=Ledger(d+"/test.db")
            id,token=l.propose(self.rank("checkout"))
            with self.assertRaises(ValueError): l.execute(id)
            with self.assertRaises(ValueError): l.approve(id,"wrong")
            l.approve(id,token)
            runner=Mock()
            self.assertEqual(l.execute(id,runner=runner),"DRY_RUN")
            runner.assert_not_called()
            with self.assertRaises(ValueError): l.execute(id)
            l.db.close()
    def test_forbidden(self):
        with tempfile.TemporaryDirectory() as d:
            l=Ledger(d+"/test.db")
            with self.assertRaises(ValueError): l.propose(self.rank("database"))
            l.db.close()
    def test_live_contract(self):
        with tempfile.TemporaryDirectory() as d:
            l=Ledger(d+"/test.db")
            id,t=l.propose(self.rank("payments"))
            l.approve(id,t)
            runner=Mock()
            self.assertEqual(l.execute(id,live=True,runner=runner),"ROLLOUT_COMPLETE")
            self.assertEqual(runner.call_count,3)
            self.assertIn("kind-aiops-lab",runner.call_args_list[1].args[0])
            l.db.close()
    def test_live_failure(self):
        with tempfile.TemporaryDirectory() as d:
            l=Ledger(d+"/test.db"); id,t=l.propose(self.rank("checkout")); l.approve(id,t)
            runner=Mock(side_effect=subprocess.TimeoutExpired("kubectl",1))
            self.assertEqual(l.execute(id,True,runner),"NEEDS_REVIEW")
            l.db.close()
if __name__=="__main__": unittest.main()
