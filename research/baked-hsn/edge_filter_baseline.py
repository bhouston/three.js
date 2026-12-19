"""Development-only fixed-guide edge-aware a-trous filter baseline.

Run python edge_filter_baseline.py HSN_CHECKOUT > edge-filter-baseline.json.
"""
import hashlib
import json
import pathlib
import sys

import numpy as np
from scipy.ndimage import gaussian_filter


def atrous(image, guide, iterations=3, sigma=0.1):
    """Periodic B3-spline a-trous with a fixed guide, not a production denoiser."""
    result = image.astype(np.float64)
    weights = (1, 4, 6, 4, 1)
    for level in range(iterations):
        spacing = 1 << level
        total = np.zeros_like(result)
        norm = np.zeros_like(result)
        for iy, wy in enumerate(weights):
            for ix, wx in enumerate(weights):
                shift = ((iy - 2) * spacing, (ix - 2) * spacing)
                nearby = np.roll(result, shift, axis=(0, 1))
                guide_nearby = np.roll(guide, shift, axis=(0, 1))
                weight = wy * wx * np.exp(-((guide_nearby - guide) ** 2) / (2 * sigma ** 2))
                total += weight * nearby
                norm += weight
        result = total / norm
    return result


def main(root):
    files = {
        'analysis/temporal/noises.py': 'a55bda4bc77d9a729fb82ab32ea5c26de143b5fdedcaf9cbac07655d0479906d',
        'textures/fast/gauss1-ema01-spatio-temporal.png': '2f720e87953d2f013a17e5ed13649aeddbee93ba913da90c4c87b4f2d7bdad11',
    }
    for name, expected in files.items():
        raw = (root / name).read_bytes()
        if name.endswith('.py'):
            raw = raw.replace(b'\r\n', b'\n')
        if hashlib.sha256(raw).hexdigest() != expected:
            raise ValueError(f'Input differs: {name}')
    sys.path.insert(0, str(root / 'analysis/temporal'))
    import noises

    y, x = np.mgrid[:128, :128]
    # .25/.75 are exact bin probabilities; .3/.7 retain continuous truth.
    guide = (x >= 64).astype(float)
    # Both boundaries are edges because all filters use periodic boundaries.
    edge = (x < 4) | ((x >= 60) & (x < 68)) | (x >= 124)
    results = []
    for thresholds in ((.25, .75), (.3, .7)):
        truth = np.where(x < 64, *thresholds)
        for sampler in ('hsn', 'fast'):
            for seed in (range(1, 5) if sampler == 'hsn' else [None]):
                for start in (0, 8, 16, 24):
                    acc = np.zeros_like(truth)
                    norm = 0.
                    for age in range(1, 9):
                        frame = start + age - 1
                        u = noises.hsn(x, y, frame, 1, seed=seed)[0] if seed is not None else noises.fast(x, y, frame, 1)[0]
                        u = (np.floor(u * 256) + .5) / 256
                        acc = .9 * acc + .1 * (u < truth)
                        norm = .9 * norm + .1
                        if age not in (1, 2, 4, 8):
                            continue
                        image = acc / norm
                        outputs = {'none': image, 'gaussian': gaussian_filter(image, 1, mode='wrap', truncate=4),
                                   'atrous': atrous(image, guide)}
                        for name, value in outputs.items():
                            error = value - truth
                            results.append({'thresholds': thresholds, 'sampler': sampler, 'seed': seed, 'start': start, 'age': age, 'filter': name,
                                            'rmse': float(np.sqrt(np.mean(error ** 2))),
                                            'edge_rmse': float(np.sqrt(np.mean(error[edge] ** 2))),
                                            'interior_rmse': float(np.sqrt(np.mean(error[~edge] ** 2)))})
    print(json.dumps({'inputs': files, 'protocol': '128² periodic synthetic threshold field: left/right .25/.75 or .3/.7; fixed noiseless guide, normalized EMA alpha .1; a-trous B3 kernel 3 iterations at strides 1,2,4, guide sigma .1; 8-bit bin centers; development HSN seeds 1-4 and starts 0,8,16,24; FAST one fixed atlas and four starts; edge four columns on each side of each periodic boundary.', 'results': results}, indent=2, allow_nan=False))


if __name__ == '__main__':
    main(pathlib.Path(sys.argv[1]).resolve())
