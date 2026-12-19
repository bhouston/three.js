"""Development-only reset histories under sigma-2 Gaussian and binomial filters.

Run: python research/baked-hsn/filter_histories.py PATH_TO_HSN_CHECKOUT > filter-histories.json
"""
import hashlib
import importlib.util
import json
import pathlib
import sys

import numpy as np
from scipy.ndimage import convolve, gaussian_filter

N = 128
STARTS = (0, 8, 16, 24)
AGES = (1, 2, 4, 8)
ALPHA = 0.1
BINOMIAL = np.outer([1, 2, 1], [1, 2, 1]) / 16


def filtered(error, name):
    if name == 'gaussian2':
        return gaussian_filter(error, 2, mode='wrap', truncate=4)
    if name == 'binomial3':
        return convolve(error, BINOMIAL, mode='wrap')
    raise ValueError(name)


def main(root):
    root = pathlib.Path(root).resolve()
    source = root / 'analysis/temporal/noises.py'
    asset = root / 'textures/fast/gauss1-ema01-spatio-temporal.png'
    noise_sha = hashlib.sha256(source.read_bytes().replace(b'\r\n', b'\n')).hexdigest()
    fast_sha = hashlib.sha256(asset.read_bytes()).hexdigest()
    if noise_sha != 'a55bda4bc77d9a729fb82ab32ea5c26de143b5fdedcaf9cbac07655d0479906d' or fast_sha != '2f720e87953d2f013a17e5ed13649aeddbee93ba913da90c4c87b4f2d7bdad11':
        raise ValueError('HSN sampler or FAST atlas differs from the pinned revision')
    spec = importlib.util.spec_from_file_location('pinned_hsn_noises', source)
    noises = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(noises)
    y, x = np.mgrid[:N, :N]
    probes = {
        'threshold_0.3': (1, lambda u: u[0] < 0.3, 0.3),
        'threshold_0.5': (1, lambda u: u[0] < 0.5, 0.5),
        'box_0.3_0.6': (2, lambda u: (u[0] < 0.3) & (u[1] < 0.6), 0.18),
    }
    rows = []
    for sampler in ('hsn', 'fast'):
        # FAST has one deterministic atlas and four windows, not four independent seeds.
        for seed in (range(1, 5) if sampler == 'hsn' else (None,)):
            for start in STARTS:
                for name, (dims, evaluate, truth) in probes.items():
                    acc = np.zeros((N, N), dtype=np.float64)
                    weight = 0.0
                    for age in range(1, max(AGES) + 1):
                        frame = start + age - 1
                        if sampler == 'hsn':
                            u = noises.hsn(x, y, frame, dims, seed=seed)
                            u = (np.floor(u * 256) + 0.5) / 256
                        else:
                            u = noises.fast(x, y, frame, dims)
                        acc = (1 - ALPHA) * acc + ALPHA * evaluate(u)
                        weight = (1 - ALPHA) * weight + ALPHA
                        if age in AGES:
                            error = acc / weight - truth
                            for flt in ('gaussian2', 'binomial3'):
                                result = filtered(error, flt)
                                rows.append(dict(sampler=sampler, seed=seed, start=start, integrand=name,
                                                 frames=age, filter=flt, rmse=float(np.sqrt(np.mean(result ** 2)))))
    return dict(hsn_commit='2eaaf62332f1f8c8abe7c9c39ca74f821dfeaa45', sampler_sha256=noise_sha,
                fast_sha256=fast_sha, size=N, seeds=[1, 2, 3, 4], starts=list(STARTS),
                ema_alpha=ALPHA, quantization='8-bit bin centers', boundary='periodic',
                filters={'gaussian2': 'sigma=2, truncate=4 (radius=8)',
                         'binomial3': 'outer([1,2,1], [1,2,1])/16'}, results=rows)


if __name__ == '__main__':
    if len(sys.argv) != 2:
        raise SystemExit('Expected path to pinned HSN checkout')
    print(json.dumps(main(sys.argv[1]), indent=2, allow_nan=False))
