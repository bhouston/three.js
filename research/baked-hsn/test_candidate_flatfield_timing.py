import json
import pathlib
import subprocess
import tempfile
import unittest
from unittest.mock import patch

import candidate_flatfield_timing as timing


class CandidateTimingTests(unittest.TestCase):
    def test_invalid_repeats(self):
        with self.assertRaises(ValueError):
            timing.main('.', 0)

    def test_exact_comparison_and_scope(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp)
            (root / 'sampler.py').write_text('sample', encoding='utf-8')
            (root / 'expected.json').write_text('{"result": 123}', encoding='utf-8')
            with patch.object(timing, 'HERE', root), patch.object(timing, 'CASES', (('sampler.py', 'expected.json'),)), patch.object(timing.subprocess, 'run') as run:
                run.return_value = subprocess.CompletedProcess([], 0, stdout=json.dumps({'result': 123}), stderr='')
                result = timing.main(root, 2)
                self.assertEqual(len(result['samples']), 2)
                self.assertEqual([s['repeat'] for s in result['samples']], [1, 2])
                self.assertFalse(result['all_tier_a_metrics_covered'])
                self.assertFalse(result['phase_1_gate_passed'])
                self.assertFalse(result['fresh_gpu_work'])
                run.return_value.stdout = '{"result": 124}'
                with self.assertRaisesRegex(ValueError, 'differs'):
                    timing.main(root)
                run.side_effect = subprocess.CalledProcessError(1, 'sampler')
                with self.assertRaises(subprocess.CalledProcessError):
                    timing.main(root)


if __name__ == '__main__':
    unittest.main()
