"""Compare development SSR reference images and sampler RMSE estimates.

Usage: python ssr_reference_check.py OLD_CAPTURE_DIRECTORY NEW_4096_CAPTURE_DIRECTORY
"""
import hashlib
import json
import pathlib
import statistics
import sys

import numpy as np


def load(root, name, expected_seed, expected_frames):
    meta = json.loads((root / f'{name}.json').read_text(encoding='utf-8-sig'))
    job, adapter, result = meta['job'], meta['adapter'], meta['result']
    if adapter['isFallbackAdapter'] is not False or adapter['vendor'] != 'nvidia':
        raise ValueError(f'{name}: expected verified NVIDIA hardware')
    if result['frameClock'] != 'manual-v1' or result['frameIndexAdvance'] != expected_frames or result['frames'] != expected_frames or result['nonFinite'] != 0:
        raise ValueError(f'{name}: incorrect frame clock, frame count, or non-finite values')
    if job['query'] != f'noise=white&seed={expected_seed}' or job['warmup'] != 128 or result['warmup'] != 128 or result['width'] != 960 or result['height'] != 720 or result['noise'] != 'white':
        raise ValueError(f'{name}: incorrect scene, seed, warmup or dimensions')
    filename = root / f'{name}_mean.f32'
    raw = filename.read_bytes()
    image = np.frombuffer(raw, dtype='<f4').astype(np.float64)
    if image.size != 960 * 720 * 3 or not np.isfinite(image).all():
        raise ValueError(f'{name}: invalid float32 image')
    return meta, image, hashlib.sha256(raw).hexdigest()


def main(old_root, new_root):
    old_root, new_root = pathlib.Path(old_root), pathlib.Path(new_root)
    old = [load(old_root, f'white_head_s{seed}', seed, 1024) for seed in range(1, 5)]
    new = [load(new_root, f'white_4096_s{seed}', seed, 4096) for seed in range(1, 5)]
    old_mean = sum(row[1] for row in old) / 4
    new_mean = sum(row[1] for row in new) / 4
    rms = lambda a: float(np.sqrt(np.mean(np.square(a))))
    # Four seed realizations provide only a small descriptive between-seed spread.
    sem = np.sqrt(sum((row[1] - new_mean) ** 2 for row in new) / (4 * 3))
    summaries = []
    for prefix, sampler in [('hsn', 'hsn'), ('h', 'fast')]:
        for i in range(3):
            name = f'{prefix}_r{i}'
            meta = json.loads((old_root / f'{name}.json').read_text(encoding='utf-8-sig'))
            result, adapter = meta['result'], meta['adapter']
            if adapter['isFallbackAdapter'] is not False or adapter['vendor'] != 'nvidia' or result['frameClock'] != 'manual-v1' or result['frameIndexAdvance'] != 256 or result['frames'] != 256 or result['nonFinite'] != 0:
                raise ValueError(f'{name}: invalid evaluation capture')
            pixels = np.fromfile(old_root / f'{name}_mean.f32', dtype='<f4').astype(np.float64)
            if pixels.size != new_mean.size or not np.isfinite(pixels).all():
                raise ValueError(f'{name}: invalid pixel data')
            old_rmse = float(np.sqrt(result['temporalVariance'] + np.mean((pixels - old_mean) ** 2)))
            new_rmse = float(np.sqrt(result['temporalVariance'] + np.mean((pixels - new_mean) ** 2)))
            summaries.append(dict(name=name, sampler=sampler, old_reference_rmse=old_rmse, new_reference_rmse=new_rmse))
    return dict(scope='development static SSR; filtered white reference; not ground truth',
                old_frames=1024, new_frames=4096, warmup=128, seeds=[1, 2, 3, 4],
                adapter=new[0][0]['adapter'], chrome=new[0][0]['chrome'],
                new_reference_hashes={f'seed_{i + 1}': r[2] for i, r in enumerate(new)},
                old_reference_hashes={f'seed_{i + 1}': r[2] for i, r in enumerate(old)},
                reference_change_rms=rms(new_mean - old_mean),
                same_seed_label_old_vs_new_rms=[rms(new[i][1] - old[i][1]) for i in range(4)],
                new_reference_spatial_rms_of_seed_standard_error=rms(sem),
                new_reference_seed_pair_rms=[dict(a=i + 1, b=j + 1, rms=rms(new[i][1] - new[j][1])) for i in range(4) for j in range(i + 1, 4)],
                new_capture_wall_ms=[row[0]['result']['ms'] for row in new],
                candidate_runs=summaries,
                candidate_mean_rmse={sampler: dict(old=statistics.mean(r['old_reference_rmse'] for r in summaries if r['sampler'] == sampler),
                                                    new=statistics.mean(r['new_reference_rmse'] for r in summaries if r['sampler'] == sampler)) for sampler in ('hsn', 'fast')})


if __name__ == '__main__':
    if len(sys.argv) != 3:
        raise SystemExit('Expected OLD_CAPTURE_DIRECTORY NEW_4096_CAPTURE_DIRECTORY')
    print(json.dumps(main(sys.argv[1], sys.argv[2]), indent=2, allow_nan=False))
