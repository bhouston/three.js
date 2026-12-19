"""Development-only joint-distribution diagnostics for two-value samplers.

Run python pair_dependence.py HSN_CHECKOUT > pair-dependence.json.
"""
import hashlib
import json
import pathlib
import sys

import numpy as np


def statistics(u, axis):
    """Pearson correlation and joint-uniform chi-square / 63 along sample axis.

    Other axes identify independent groups for descriptive aggregation only.
    """
    a = np.moveaxis(u[0], axis, -1)
    b = np.moveaxis(u[1], axis, -1)
    n = a.shape[-1]
    centered_a = a - np.mean(a, axis=-1, keepdims=True)
    centered_b = b - np.mean(b, axis=-1, keepdims=True)
    denominator = np.sqrt(np.sum(centered_a ** 2, axis=-1) * np.sum(centered_b ** 2, axis=-1))
    if np.any(denominator == 0):
        raise ValueError('Pearson correlation undefined for a constant group')
    correlation = np.sum(centered_a * centered_b, axis=-1) / denominator
    if not np.all(np.isfinite(u)) or np.any((u < 0) | (u >= 1)):
        raise ValueError('Samples must be finite and lie in [0,1)')
    bins = np.floor(a * 8).astype(np.int64) * 8 + np.floor(b * 8).astype(np.int64)
    flat = bins.reshape(-1, n)
    groups = np.arange(flat.shape[0], dtype=np.int64)[:, None]
    counts = np.bincount((flat + 64 * groups).ravel(), minlength=flat.shape[0] * 64).reshape(-1, 64)
    expected = n / 64
    chi = np.sum((counts - expected) ** 2 / expected, axis=-1).reshape(a.shape[:-1]) / 63
    return correlation, chi


def main(root):
    hashes = {
        'analysis/temporal/noises.py': 'a55bda4bc77d9a729fb82ab32ea5c26de143b5fdedcaf9cbac07655d0479906d',
        'textures/fast/gauss1-ema01-spatio-temporal.png': '2f720e87953d2f013a17e5ed13649aeddbee93ba913da90c4c87b4f2d7bdad11',
    }
    for name, expected in hashes.items():
        data = (root / name).read_bytes()
        if name.endswith('.py'):
            data = data.replace(b'\r\n', b'\n')
        if hashlib.sha256(data).hexdigest() != expected:
            raise ValueError(f'Input differs: {name}')
    sys.path.insert(0, str(root / 'analysis/temporal'))
    import noises

    results = []
    for sampler in ('hsn', 'fast', 'white'):
        for seed in (range(1, 5) if sampler != 'fast' else [None]):
            def sample(x, y, n):
                if sampler == 'hsn':
                    u = noises.hsn(x, y, n, 2, seed=seed)
                elif sampler == 'white':
                    u = noises.white(x, y, n, 2, salt=seed)
                else:
                    u = noises.fast(x, y, n, 2)
                return (np.floor(u * 256) + .5) / 256

            y, x = np.mgrid[:128, :128]
            for frame in (0, 8, 16, 24):
                u = sample(x, y, frame).reshape(2, -1)
                r, chi = statistics(u, 0)
                results.append({'sampler': sampler, 'seed': seed, 'scope': 'spatial', 'frame': frame,
                                'pearson_r': float(r), 'joint_uniform_chi2_per_dof': float(chi)})
            y, x = np.mgrid[:32, :32]
            frames = np.arange(256)[:, None, None]
            u = sample(x[None], y[None], frames)
            r, chi = statistics(u, 0)
            results.append({'sampler': sampler, 'seed': seed, 'scope': 'temporal', 'frame': 0,
                            'mean_abs_pearson_r': float(np.mean(np.abs(r))),
                            'mean_joint_uniform_chi2_per_dof': float(np.mean(chi)),
                            'max_abs_pearson_r': float(np.max(np.abs(r)))})
    print(json.dumps({'input_sha256': hashes, 'protocol': 'Matched 8-bit bin centers; two sample dimensions; joint 8x8 equiprobable bins, chi-square divided by 63; Pearson r. Spatial 128² at frames 0,8,16,24; temporal 256 consecutive frames at each pixel in a 32² region. HSN root seeds 1–4, PCG white salt seeds 1–4, FAST one fixed atlas. Spatial pixels and temporal pixel groups are correlated; statistics are descriptive and do not constitute calibrated hypothesis tests.', 'results': results}, indent=2, allow_nan=False))


if __name__ == '__main__':
    main(pathlib.Path(sys.argv[1]).resolve())
