"""Single-frame peak and ring anisotropy probes on development data only."""
import hashlib
import json
import pathlib
import sys

import numpy as np

root = pathlib.Path(sys.argv[1]).resolve()
source = root / 'analysis' / 'temporal' / 'noises.py'
texture = root / 'textures' / 'fast' / 'gauss1-ema01-spatio-temporal.png'
source_sha = hashlib.sha256(source.read_bytes().replace(b'\r\n', b'\n')).hexdigest()
texture_sha = hashlib.sha256(texture.read_bytes()).hexdigest()
if source_sha != 'a55bda4bc77d9a729fb82ab32ea5c26de143b5fdedcaf9cbac07655d0479906d' or texture_sha != '2f720e87953d2f013a17e5ed13649aeddbee93ba913da90c4c87b4f2d7bdad11':
    raise ValueError('Sampler or atlas differs from pinned revision')
sys.path.insert(0, str(source.parent))
import noises  # noqa: E402

n = 128
y, x = np.mgrid[:n, :n]
f = np.fft.fftfreq(n) * n
ky, kx = np.meshgrid(f, f, indexing='ij')
ring = np.rint(np.hypot(kx, ky)).astype(int)
results = []
spectra = {'hsn': [], 'fast': []}
for seed, start in zip(range(1, 5), (0, 8, 16, 24)):
    for age in range(8):
        for sampler in ('hsn', 'fast'):
            u = noises.hsn(x, y, start + age, 1, seed=seed)[0] if sampler == 'hsn' else noises.fast(x, y, start + age, 1)[0]
            if sampler == 'hsn':
                u = (np.floor(u * 256) + .5) / 256
            p = np.abs(np.fft.fft2(u.astype(np.float64) - np.mean(u))) ** 2
            p[0, 0] = 0
            spectra[sampler].append(p)
            anisotropy = []
            for k in range(4, n // 2 + 1):
                q = p[ring == k]
                mean = q.mean()
                if mean > 1e-20:
                    anisotropy.append(10 * np.log10(max(q.var(ddof=1) / mean ** 2, 1e-12)))
            results.append({'sampler': sampler, 'seed': seed, 'start': start, 'frame': start + age,
                            'peak_fraction': float(p.max() / p.sum()), 'anisotropy_db': float(np.mean(anisotropy))})
ensemble = {}
for sampler, fields in spectra.items():
    p = np.mean(fields, axis=0)
    anisotropy = []
    for k in range(4, n // 2 + 1):
        q = p[ring == k]
        mean = q.mean()
        if mean > 1e-20:
            anisotropy.append(10 * np.log10(max(q.var(ddof=1) / mean ** 2, 1e-12)))
    ensemble[sampler] = {'peak_fraction': float(p.max() / p.sum()),
                         'anisotropy_db': float(np.mean(anisotropy))}
print(json.dumps({'size': n, 'quantization': '8-bit bin centers', 'boundary': 'periodic',
                  'rings': 'rounded FFT radius 4 through 64; results use individual periodograms; ensemble uses their mean',
                  'ensemble_note': '32 correlated frames: four paired development seeds and starts, eight frames each; FAST uses one fixed atlas. Not independent replicates or the historical eight-realization protocol.',
                  'source_sha256': source_sha, 'texture_sha256': texture_sha, 'ensemble': ensemble, 'results': results}, indent=2))
