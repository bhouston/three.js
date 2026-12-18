"""Headline audit regression tests, using committed numerical sources."""
import copy
import importlib.util
import json
import math
from pathlib import Path
import unittest

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('headline_claim_check', HERE / 'headline_claim_check.py')
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class HeadlineAuditTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.inputs = {key: json.loads((HERE / name).read_text(encoding='utf-8-sig'))
                      for key, name in module.FILES.items()}

    def test_expected_and_deterministic(self):
        result = module.main(HERE)
        expected = json.loads((HERE / 'headline-claim-check.json').read_text(encoding='utf-8-sig'))
        self.assertEqual(result, expected)
        self.assertEqual(len(result['claims']), 7)
        self.assertEqual(len(result['unresolved']), 4)

    def test_reject_invalid_data_and_changed_claim(self):
        for value in (math.nan, math.inf, -1, 0):
            data = copy.deepcopy(self.inputs)
            data['scalar_hsn']['agg']['step']['box1/gauss1'] = value
            with self.assertRaises(ValueError):
                module.analyze(data)
        data = copy.deepcopy(self.inputs)
        data['scalar_hsn']['max_absolute_difference'] = math.nan
        with self.assertRaises(ValueError):
            module.analyze(data)
        data = copy.deepcopy(self.inputs)
        data['pair_hsn']['agg']['all']['box1/gauss1'] *= 1.2
        with self.assertRaises(ValueError):
            module.analyze(data)
        data = copy.deepcopy(self.inputs)
        del data['ema_fast']['agg']['all']['ema0.1/gauss1']
        with self.assertRaises(KeyError):
            module.analyze(data)


if __name__ == '__main__':
    unittest.main()
