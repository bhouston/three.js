"""Compare the four-slice FAST subset directly with the pinned historical compute()."""
import hashlib
import pathlib
import sys

from spectral_ensemble_dev import run

root = pathlib.Path(sys.argv[1]).resolve()
original_path = root / 'analysis' / 'spatial' / 'run_all.py'
sha = hashlib.sha256(original_path.read_bytes().replace(b'\r\n', b'\n')).hexdigest()
if sha != '20f32a04ca6e27000cdcab41a63ef3fab32654b19d69d21db0e0e99045f562b8':
    raise ValueError('Historical spectral implementation differs from pinned revision')
ours = run(root)['results']
import run_all as original  # noqa: E402
original.R = 4
original_fields = original.fields
original.fields = lambda key, count=4: original_fields(key, count=4)
for sampler in ('hsn', 'white', 'fast'):
 _, measured = original.compute(sampler)  # fields() is clamped to the four development inputs, including HSN's extra probe.
 for source, output in [('peak_value', 'peak_value'), ('peak_mask', 'peak_mask'),
                       ('peak_mask128', 'peak_mask128'), ('peak_mask128_hann', 'peak_mask128_hann'),
                       ('ani_mean', 'ani_mean_db'), ('ani_median', 'ani_median_db'), ('ani_max', 'ani_max_db')]:
    actual, expected = measured['spec'][source], ours[sampler][output]
    if abs(actual - expected) > 1e-12:
        raise AssertionError(f'{sampler}/{source}: historical {actual}, current {expected}')
print('PASS all 21 D2 values match original compute() on four development fields per sampler')
