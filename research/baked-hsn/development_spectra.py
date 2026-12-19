"""Compare matched-8-bit scalar threshold spectra on development inputs.

Usage: python development_spectra.py HSN_CHECKOUT GSA_CHECKOUT STBN_ARCHIVE
"""
import hashlib
import io
import json
import pathlib
import sys
import zipfile

import numpy as np
from PIL import Image

root, gsa_root, stbn_path = map(lambda p: pathlib.Path(p).resolve(), sys.argv[1:4])
source = root / 'analysis/temporal/noises.py'
source_sha = hashlib.sha256(source.read_bytes().replace(b'\r\n', b'\n')).hexdigest()
if source_sha != 'a55bda4bc77d9a729fb82ab32ea5c26de143b5fdedcaf9cbac07655d0479906d':
    raise ValueError('HSN source differs')
sys.path.insert(0, str(source.parent))
import noises  # noqa: E402

fast_path = root / 'textures/fast/gauss1-ema01-spatio-temporal.png'
fast_sha = hashlib.sha256(fast_path.read_bytes()).hexdigest()
if fast_sha != '2f720e87953d2f013a17e5ed13649aeddbee93ba913da90c4c87b4f2d7bdad11':
    raise ValueError('FAST atlas differs')
gsa_path = gsa_root / 'packages/example/public/noise/gsa.png'
gsa_sha = hashlib.sha256(gsa_path.read_bytes()).hexdigest()
if gsa_sha != 'cf538357aff97550a45f74f7c30b8a10a8fc4c2cd78d723cf18f4f39bee74ad5':
    raise ValueError('GSA atlas differs')
with Image.open(gsa_path) as im:
    if im.size != (128, 4096) or im.mode != 'L':
        raise ValueError('GSA atlas format differs')
    gsa = np.asarray(im).reshape(32, 128, 128)
if hashlib.sha256(gsa.tobytes()).hexdigest() != 'f335d55f6e719d55313080225f7627a4aa684aded481608da2bb72b3e3fc627c':
    raise ValueError('GSA decoded atlas differs')
stbn_bytes = stbn_path.read_bytes()
stbn_sha = hashlib.sha256(stbn_bytes).hexdigest()
if stbn_sha != 'f262aaa79704b913ad1ac22b11674931c5c16a788688f8ce49ec43d59eb5c747':
    raise ValueError('STBN archive differs')
with zipfile.ZipFile(io.BytesIO(stbn_bytes)) as z:
    names = {}
    for name in z.namelist():
        base = pathlib.PurePosixPath(name).name
        if base.startswith('stbn_scalar_2Dx1Dx1D_128x128x64x1_') and base.endswith('.png'):
            if base in names:
                raise ValueError('Duplicate STBN scalar slice')
            names[base] = name
    data = []
    for i in range(64):
        with Image.open(io.BytesIO(z.read(names[f'stbn_scalar_2Dx1Dx1D_128x128x64x1_{i}.png']))) as im:
            if im.size != (128, 128) or im.mode != 'L':
                raise ValueError('STBN scalar slice format differs')
            data.append(np.asarray(im))
    # The reference STBN loader requires both arrays; this measurement uses only scalar.
    noises._TEX['stbn'] = (np.stack(data), None)
ranks = noises.void_and_cluster(size=64, sigma=1.5, seed=1)
rank_sha = hashlib.sha256(ranks.astype('<u2').tobytes()).hexdigest()
if rank_sha != '41cb360e6555aed0d4936f02e5f07fd45e7c626341296cd78a5d5485ac59923c':
    raise ValueError('Generated V&C mask differs')
noises._VC = ((ranks + .5) / 4096).astype(np.float32)

y, x = np.mgrid[:128, :128]
fy, fx = np.meshgrid(np.fft.fftfreq(128), np.fft.fftfreq(128), indexing='ij')
radius = np.hypot(fx, fy)
low = (radius > 0) & (radius < .05)  # 0.1 times Nyquist; exclude DC


def sample(method, seed, frame):
    if method == 'hsn':
        value = noises.hsn(x, y, frame, 1, seed=seed)[0]
    elif method == 'white':
        value = noises.white(x, y, frame, 1, salt=seed)[0]
    elif method == 'fast':
        value = noises.fast(x, y, frame, 1)[0]
    elif method == 'stbn':
        value = noises.stbn(x, y, frame, 1)[0]
    elif method == 'vc_weyl':
        value = noises.vc_golden(x, y, frame, 1)[0]
    elif method == 'gsa':
        cycle = (frame // 32) % 128
        value = (gsa[frame % 32, (y + 71 * cycle) % 128, (x + 37 * cycle) % 128].astype(np.float32) + .5) / 256
    else:
        raise ValueError(method)
    return (np.floor(value * 256) + .5) / 256


rows = []
for method in ('hsn', 'white', 'fast', 'stbn', 'vc_weyl', 'gsa'):
    seeds = range(1, 5) if method in ('hsn', 'white') else (None,)
    for seed in seeds:
        for frame in (0, 1, 7, 100):
            field = (sample(method, seed, frame) < .5).astype(np.float64)
            power = np.abs(np.fft.fft2(field - field.mean())) ** 2 / field.size
            rows.append({'sampler': method, 'seed': seed, 'frame': frame,
                         'threshold_fraction': float(field.mean()),
                         'low_mean_power': float(np.mean(power[low])),
                         'non_dc_mean_power': float(np.mean(power[radius > 0]))})
for row in rows:
    ref = np.mean([r['low_mean_power'] for r in rows if r['sampler'] == 'white' and r['frame'] == row['frame']])
    row['white_reference_low_mean_power'] = float(ref)
    row['low_power_ratio_to_white'] = row['low_mean_power'] / ref
    row['low_power_db_to_white'] = float(10 * np.log10(row['low_power_ratio_to_white']))
print(json.dumps({
    'source_sha256': source_sha, 'fast_sha256': fast_sha, 'stbn_sha256': stbn_sha,
    'gsa_sha256': gsa_sha, 'vc_rank_sha256_u16le': rank_sha,
    'protocol': '128x128, threshold u<0.5, native/matched 8-bit bin centers, unwindowed DFT, DC removed, mean power at 0<radial frequency<0.05 cycles/pixel, normalized to four PCG white salt seeds mean at the same frame. HSN root seeds 1–4; white salts 1–4; V&C, FAST, STBN and GSA fixed assets. Frame windows not independent.',
    'low_frequency_bin_count': int(low.sum()), 'results': rows,
}, indent=2, allow_nan=False))
