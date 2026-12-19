import io,json,unittest
from unittest.mock import patch
from collect import collect
from engine import DEPENDENCIES

class CollectorTests(unittest.TestCase):
    def response(self, missing=False, duplicate=False):
        result=[{"metric":{"service":service},"values":[[0,"0.1"],[30,"0.2"]]} for service in DEPENDENCIES]
        if missing: result[0]["values"].pop()
        if duplicate: result.append(result[0])
        return io.BytesIO(json.dumps({"status":"success","data":{"resultType":"matrix","result":result}}).encode())

    def test_complete_matrix(self):
        with patch("collect.urlopen",side_effect=lambda *a,**k:self.response()):
            self.assertEqual(len(list(collect("http://localhost",0,30,30))),8)

    def test_missing_sample_rejected(self):
        with patch("collect.urlopen",side_effect=lambda *a,**k:self.response(missing=True)):
            with self.assertRaises(ValueError): list(collect("http://localhost",0,30,30))

    def test_duplicate_sample_rejected(self):
        with patch("collect.urlopen",side_effect=lambda *a,**k:self.response(duplicate=True)):
            with self.assertRaises(ValueError): list(collect("http://localhost",0,30,30))
