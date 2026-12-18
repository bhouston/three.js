"""Compare renderer-bound development reference with historical SSR captures.

Usage: python compare_bound_ssr.py TREE OLD_REFERENCE BOUND_MANIFEST CANDIDATES DIR1 DIR2 DIR3 DIR4
"""
import hashlib
import json
import math
import pathlib
import sys

import numpy as np

from bound_ssr_manifest import build
from verify_ssr_reference_manifest import verify

HERE = pathlib.Path(__file__).resolve().parent


def rms(v):
    return float(np.sqrt(np.mean(np.square(v))))


def compare(old_images, new_images, candidates):
    if len(old_images) != 4 or len(new_images) != 4:
        raise ValueError('Four images required per reference')
    old, new = np.stack(old_images), np.stack(new_images)
    if old.shape != new.shape or not np.isfinite(old).all() or not np.isfinite(new).all():
        raise ValueError('Invalid reference arrays')
    old_mean, new_mean = old.mean(axis=0), new.mean(axis=0)
    out = {'reference_mean_difference_rms': rms(new_mean - old_mean),
           'old_seed_variance_mean': float(np.mean(np.var(old, axis=0, ddof=1))),
           'new_seed_variance_mean': float(np.mean(np.var(new, axis=0, ddof=1))),
           'old_spatial_rms_seed_standard_error': rms(np.std(old, axis=0, ddof=1) / 2),
           'new_spatial_rms_seed_standard_error': rms(np.std(new, axis=0, ddof=1) / 2),
           'old_pairwise_rms': [rms(old[i] - old[j]) for i in range(4) for j in range(i + 1, 4)],
           'new_pairwise_rms': [rms(new[i] - new[j]) for i in range(4) for j in range(i + 1, 4)],
           'same_seed_old_new_rms': [rms(new[i] - old[i]) for i in range(4)], 'candidate_runs': []}
    for name, sampler, image, variance in candidates:
        if image.shape != old_mean.shape or not np.isfinite(image).all() or not np.isfinite(variance) or variance < 0:
            raise ValueError(f'{name}: invalid candidate')
        out['candidate_runs'].append({'name': name, 'sampler': sampler,
            'old_reference_rmse': math.sqrt(variance + rms(image - old_mean) ** 2),
            'new_reference_rmse': math.sqrt(variance + rms(image - new_mean) ** 2)})
    return out


def load_candidate(root, row, index):
    name, sampler = row['name'], row['sampler']
    meta = json.loads((root / f'{name}.json').read_text(encoding='utf-8-sig'))
    result, adapter, job = meta['result'], meta['adapter'], meta['job']
    if adapter.get('isFallbackAdapter') is not False or adapter.get('vendor') != 'nvidia':
        raise ValueError(f'{name}: invalid historical adapter metadata')
    expected = {'name': name, 'frameClock': 'manual-v1', 'frameIndexAdvance': 256, 'frames': 256,
                'warmup': [128, 171, 233][index], 'width': 960, 'height': 720, 'nonFinite': 0,
                'noise': 'default' if sampler == 'hsn' else 'h'}
    if any(result.get(k) != v for k, v in expected.items()) or job.get('name') != name or job.get('warmup') != expected['warmup'] or job.get('frames') != 256:
        raise ValueError(f'{name}: invalid historical capture metadata')
    raw = (root / f'{name}_mean.f32').read_bytes()
    if hashlib.sha256(raw).hexdigest() != row['mean_sha256']:
        raise ValueError(f'{name}: image hash mismatch')
    variance = result['temporalVariance']
    # Earlier recorded RMSE and bias anchor the otherwise unpinned metadata variance.
    if not math.isclose(variance, row['rmse'] ** 2 - row['bias'] ** 2, rel_tol=1e-10, abs_tol=1e-14):
        raise ValueError(f'{name}: temporal variance differs from recorded result')
    image = np.frombuffer(raw, dtype='<f4').astype(np.float64)
    if image.size != 960 * 720 * 3 or not np.isfinite(image).all():
        raise ValueError(f'{name}: invalid image')
    return name, sampler, image, variance


def main():
    if len(sys.argv) != 9:
        raise SystemExit(__doc__)
    tree, old_root, manifest_path, candidate_root, *dirs = map(pathlib.Path, sys.argv[1:])
    old_manifest = json.loads((HERE / 'ssr-reference-manifest.json').read_text(encoding='utf8'))
    verify(old_root, old_manifest, tree)
    bound_manifest = json.loads(manifest_path.read_text(encoding='utf8'))
    actual = build(tree, dirs, old_manifest['provenance']['reported_source_hashes'])
    if actual != bound_manifest:
        raise ValueError('Bound manifest differs from capture files and sources')
    old_images = [np.fromfile(old_root / f'white_4096_s{i}_mean.f32', dtype='<f4').astype(np.float64) for i in range(1, 5)]
    new_images = [np.fromfile(d / f'white_4096_s{i}_mean.f32', dtype='<f4').astype(np.float64) for i, d in enumerate(dirs, 1)]
    baseline = json.loads((HERE / 'ssr-results.json').read_text(encoding='utf8'))
    expected = [f'hsn_r{i}' for i in range(3)] + [f'h_r{i}' for i in range(3)]
    if [r['name'] for r in baseline['runs']] != expected:
        raise ValueError('Unexpected historical candidate set')
    candidates = [load_candidate(candidate_root, row, i % 3) for i, row in enumerate(baseline['runs'])]
    result = compare(old_images, new_images, candidates)
    result['bound_manifest_sha256'] = hashlib.sha256(manifest_path.read_bytes()).hexdigest()
    result['scope'] = 'development static scene, fixed filtered references and correlated history offsets; descriptive comparison, no parity, ground-truth or independent-stream claim; historical adapter was not renderer-bound'
    print(json.dumps(result, indent=2, allow_nan=False))


if __name__ == '__main__':
    main()
