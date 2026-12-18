"""Time fresh procedural-HSN development flat fields against recorded data.

Usage: python candidate_flatfield_timing.py HSN_CHECKOUT [REPEATS]
This is a CPU proxy, not a complete fresh bHSN Tier A evaluation.
"""
import hashlib
import json
import pathlib
import platform
import subprocess
import sys
import time

HERE = pathlib.Path(__file__).resolve().parent
CASES = (
    ('one_value_quantized.py', 'one-value-quantized.json'),
    ('two_value_quantized.py', 'two-value-quantized.json'),
    ('scalar_spectrum.py', 'scalar-spectrum.json'),
)


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def main(root, repeats=1):
    root = pathlib.Path(root).resolve()
    if not 1 <= repeats <= 10:
        raise ValueError('Repeat count must be 1–10')
    results = []
    total_start = time.perf_counter()
    for repeat in range(repeats):
        for source, expected_name in CASES:
            start = time.perf_counter()
            expected_path = HERE / expected_name
            expected = json.loads(expected_path.read_text(encoding='utf-8-sig'))
            source_path = HERE / source
            source_hash = digest(source_path)
            completed = subprocess.run([sys.executable, str(source_path), str(root)],
                                       capture_output=True, encoding='utf-8', check=True)
            observed = json.loads(completed.stdout)
            if observed != expected:
                raise ValueError(f'Fresh computation differs from {expected_name}')
            results.append({'repeat': repeat + 1, 'source': source,
                            'source_sha256': source_hash, 'expected_file': expected_name,
                            'expected_sha256': digest(expected_path),
                            'wall_seconds': time.perf_counter() - start})
    return {'scope': 'Fresh procedural HSN and fixed FAST development CPU flat fields and scalar-value spectrum; exact comparison to previously recorded outputs. Not a fresh bHSN candidate or SSR capture.',
            'python': platform.python_version(), 'platform': platform.platform(),
            'timing': 'Wall clock includes reference JSON reads and SHA-256, child interpreter startup, sampler/input hashing, fresh computations, JSON serialization, parsing and exact comparison. Excludes wrapper startup and final report write. File cache not controlled.',
            'samples': results, 'overall_wall_seconds': time.perf_counter() - total_start,
            'fresh_gpu_work': False, 'all_tier_a_metrics_covered': False,
            'phase_1_gate_passed': False}


if __name__ == '__main__':
    if len(sys.argv) not in (2, 3):
        raise SystemExit(__doc__)
    print(json.dumps(main(sys.argv[1], int(sys.argv[2]) if len(sys.argv) == 3 else 1), indent=2, allow_nan=False))
