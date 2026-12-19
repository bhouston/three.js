"""Synthetic metadata-only startup-audit validation; no GPU or quality work."""
import hashlib
import json
import pathlib
import tempfile
import unittest
from phase2_startup_audit import summarize


def write(path, data):
    raw = json.dumps(data).encode()
    path.write_bytes(raw)
    return hashlib.sha256(raw).hexdigest()


class StartupAuditTests(unittest.TestCase):
    def test_full_coverage_and_corruption_fails_closed(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp)
            rows = []
            for rep in range(3):
                for arm in ('stratified', 'white', 'hsn', 'gsa'):
                    for seed in range(1, 5):
                        for budget in (10, 30, 100, 1000):
                            rows.append({'index': len(rows), 'repetition': rep, 'arm': arm, 'seed': seed, 'budget': budget})
            write(root / 'schedule.json', {'schedule': rows})
            write(root / 'study-summary.json', {'planned': 192, 'attempted': 192, 'complete': True, 'failure': None})
            for row in rows:
                d = root / f"{row['index']:03d}"
                d.mkdir()
                write(d / 'identity.json', row)
                result = {'budgetMs': row['budget'], 'thresholdMs': row['budget'] * .8, 'acceptedMs': row['budget'] + 1, 'late': True,
                          'checkpoints': [{'step': 0, 'completedMs': row['budget'] * .8}]}
                if row['arm'] == 'gsa':
                    record = d / 'driver-output.json'
                    value = {'result': result}
                else:
                    (d / 'driver-output').mkdir()
                    record = d / 'driver-output/record.json'
                    value = {'record': {'acceptance': result}}
                record_sha = write(record, value)
                empty = hashlib.sha256(b'').hexdigest()
                (d / 'stdout.txt').write_bytes(b'')
                (d / 'stderr.txt').write_bytes(b'')
                write(d / 'outcome.json', {'identity': row, 'exitCode': 0, 'signal': None, 'timedOut': False, 'spawnError': None,
                                           'stdoutSha256': empty, 'stderrSha256': empty, 'elapsedMsThroughChildClose': 20,
                                           'validatedOutput': {'outputSha256': record_sha}})
            audit = summarize(root)
            self.assertEqual(len(audit['rows']), 192)
            self.assertTrue(all(group['late'] == 12 for group in audit['groups']))
            (root / '000' / 'stderr.txt').write_text('changed')
            with self.assertRaisesRegex(ValueError, 'Stream hash'):
                summarize(root)


if __name__ == '__main__':
    unittest.main()
