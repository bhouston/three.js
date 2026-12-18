"""Time one complete revised-gate subprocess and verify its reported manifest.

Usage: python timed_revised_gate_trial.py HSN TREE CHROME MANIFEST DIR1 DIR2 DIR3 DIR4 NEW_OUTPUT CONDITIONS
CONDITIONS must explicitly describe cache and concurrent-work conditions.
"""
import hashlib
import json
import pathlib
import subprocess
import sys
import time

HERE = pathlib.Path(__file__).resolve().parent


def main(arguments, conditions):
    if len(arguments) != 9 or not conditions.strip():
        raise ValueError('Nine trial arguments and explicit cache/concurrency conditions required')
    output = pathlib.Path(arguments[-1]).resolve()
    if output.exists():
        raise FileExistsError(output)
    start = time.perf_counter()
    process = subprocess.run([sys.executable, str(HERE / 'revised_gate_trial.py'), *arguments], capture_output=True, text=True, encoding='utf-8', check=True)
    result = json.loads(process.stdout)
    manifest = output / 'trial-manifest.json'
    payload = manifest.read_bytes()
    if json.loads(payload.decode('utf-8-sig')) != result or result.get('phase_1_gate_passed') is not False or result.get('complete_tier_a') is not False:
        raise ValueError('Trial stdout and successful manifest differ')
    elapsed = time.perf_counter() - start
    report = {'scope': 'One subprocess trial; no Phase 1 gate or FAST parity claim.',
              'timing_scope': 'Wall clock from immediately before child interpreter startup through trial stdout capture, manifest readback and verification. Wrapper interpreter startup and final timing-report serialization are excluded.',
              'cache_and_concurrent_work_conditions': conditions,
              'wall_seconds_through_manifest_verification': elapsed,
              'trial_manifest_sha256': hashlib.sha256(payload).hexdigest(),
              'timing_wrapper_sha256': hashlib.sha256(pathlib.Path(__file__).read_bytes()).hexdigest()}
    with (output / 'outer-timing.json').open('x', encoding='utf-8') as stream:
        json.dump(report, stream, indent=2, allow_nan=False)
        stream.write('\n')
    return report


if __name__ == '__main__':
    if len(sys.argv) != 11:
        raise SystemExit(__doc__)
    print(json.dumps(main(sys.argv[1:10], sys.argv[10]), indent=2, allow_nan=False))
