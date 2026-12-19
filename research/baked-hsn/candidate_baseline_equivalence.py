"""Evaluate pinned FAST/white candidate plug-ins and verify saved baselines.

Usage: python candidate_baseline_equivalence.py HSN_CHECKOUT fast|white
"""
import json
import pathlib
import sys

from candidate_flatfield import HERE, SEEDS, STARTS, evaluate, normalized_hash

BASELINES = {
    'white-baseline.json': '3fa1c24458cd650a1611687a68ca9b3e0dd4435bf64cbc3340c700b96b5fde2e',
    'one-value-quantized.json': '93b2c037e6e08128f33dfcc34af165e806963d299659aa08251382bfc829f9fe',
    'two-value-quantized.json': '511d28637b3d69aef475ae83b29498a6f74c8d141abb28f8f380c67004bf4a87',
}


def compare(candidate, reference, kind):
    if kind not in ('fast', 'white'):
        raise ValueError('Expected fast or white')
    expected_prefix = {(d, s) for d in (1, 2) for s in SEEDS}
    actual_prefix = [(r['dimensions'], r['root_seed']) for r in candidate['prefix_results']]
    expected_reset = {(d, s, st) for d in (1, 2) for s in SEEDS for st in STARTS}
    actual_reset = [(r['dimensions'], r['root_seed'], r['start']) for r in candidate['results']]
    if len(actual_prefix) != len(expected_prefix) or set(actual_prefix) != expected_prefix or len(actual_reset) != len(expected_reset) or set(actual_reset) != expected_reset:
        raise ValueError('Candidate coverage differs from development conditions')
    checks = []
    for dimensions in (1, 2):
        for seed in SEEDS:
            if kind == 'white':
                matches = [r for r in reference[str(dimensions)] if r['seed'] == seed]
                if len(matches) != 1:
                    raise ValueError('White salt seed coverage differs')
                prefix = matches[0]['prefix']
                resets = matches[0]['reset']
            else:
                source = reference[str(dimensions)]
                matches = [r for r in source['prefix_results'] if r['sampler'] == 'fast']
                if len(matches) != 1:
                    raise ValueError('Expected one fixed FAST prefix')
                prefix = matches[0]
                resets = [r for r in source['reset_results'] if r['sampler'] == 'fast']
            candidates = [r for r in candidate['prefix_results'] if r['dimensions'] == dimensions and r['root_seed'] == seed]
            if len(candidates) != 1 or any(candidates[0][k] != prefix[k] for k in ('mse_by_integrand', 'pooled_rmse')):
                raise ValueError(f'{kind} prefix mismatch for dimension {dimensions}, seed label {seed}')
            checks.append({'dimensions': dimensions, 'seed_label': seed, 'kind': 'prefix', 'start': 0})
            for start in STARTS:
                actual = [r for r in candidate['results'] if r['dimensions'] == dimensions and r['root_seed'] == seed and r['start'] == start]
                target = [r for r in resets if r['start'] == start]
                if len(actual) != 1 or len(target) != 1 or any(actual[0][k] != target[0][k] for k in ('mse_by_integrand', 'pooled_rmse')):
                    raise ValueError(f'{kind} reset mismatch for dimension {dimensions}, seed label {seed}, start {start}')
                checks.append({'dimensions': dimensions, 'seed_label': seed, 'kind': 'reset', 'start': start})
    return checks


def main(root, kind):
    if kind not in ('fast', 'white'):
        raise ValueError('Expected fast or white')
    paths = {name: HERE / name for name in BASELINES}
    if any(normalized_hash(paths[name]) != expected for name, expected in BASELINES.items()):
        raise ValueError('Pinned baseline result differs')
    plugin = HERE / f'candidate_{kind}_plugin.py'
    candidate = evaluate(pathlib.Path(root), plugin)
    if kind == 'white':
        reference = json.loads(paths['white-baseline.json'].read_text(encoding='utf-8-sig'))['results']
    else:
        reference = {str(d): json.loads(paths[name].read_text(encoding='utf-8-sig')) for d, name in [(1, 'one-value-quantized.json'), (2, 'two-value-quantized.json')]}
    checks = compare(candidate, reference, kind)
    return {'sampler': kind, 'plugin_normalized_sha256': normalized_hash(plugin),
            'reference_json_normalized_sha256': {name: BASELINES[name] for name in (('white-baseline.json',) if kind == 'white' else ('one-value-quantized.json', 'two-value-quantized.json'))},
            'protocol': 'Common development candidate evaluator: 1/2 dimensions, 8-bit bin centers, 64² prefixes at 1–1024, 128² Gaussian σ1 EMA reset ages 1/2/4/8 and starts 0/8/16/24. White seed labels are PCG salts; FAST ignores them and always uses one fixed atlas. Repeated FAST labels are not independent realizations.',
            'checked_conditions': len(checks), 'checks': checks}


if __name__ == '__main__':
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    print(json.dumps(main(sys.argv[1], sys.argv[2]), indent=2, allow_nan=False))
