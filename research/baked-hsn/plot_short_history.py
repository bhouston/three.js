"""Draw development reset histories from committed JSON; no experiments are run."""
import json
from pathlib import Path

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import numpy as np

HERE = Path(__file__).resolve().parent
AGES = (1, 2, 4, 8)
STARTS = (0, 8, 16, 24)
ROOTS = (1, 2, 3, 4)


def read(name):
    return json.loads((HERE / name).read_text(encoding='utf-8-sig'))


def collect(primary, vc, stbn, white, dimensions, gsa=None, ign=None, cprks=None):
    """Mean/range of HSN root means and fixed-texture windows."""
    if tuple(primary['reset_ages']) != AGES or tuple(vc['reset_ages']) != AGES or tuple(stbn['reset_ages']) != AGES or tuple(white['reset_ages']) != AGES:
        raise ValueError('Unexpected history ages')
    records = primary['reset_results']
    hsn = []
    for seed in ROOTS:
        entries = [r for r in records if r['sampler'] == 'hsn' and r.get('root_seed') == seed]
        if sorted(r['start'] for r in entries) != list(STARTS):
            raise ValueError(f'Missing or repeated HSN windows for root {seed}')
        hsn.append(np.mean([r['pooled_rmse'] for r in entries], axis=0))
    fast = [r for r in records if r['sampler'] == 'fast']
    vc_entries = vc['results'][str(dimensions)]['reset']
    stbn_entries = stbn['results'][str(dimensions)]['reset']
    if sorted(r['start'] for r in fast) != list(STARTS) or sorted(r['start'] for r in vc_entries) != list(STARTS) or sorted(r['start'] for r in stbn_entries) != list(STARTS):
        raise ValueError('Missing or repeated FAST/V&C windows')
    values = {'HSN': np.asarray(hsn),
              'FAST': np.asarray([r['pooled_rmse'] for r in fast]),
              'V&C + Weyl': np.asarray([r['pooled_rmse'] for r in vc_entries]),
              'STBN': np.asarray([r['pooled_rmse'] for r in stbn_entries])}
    white_seeds = white['results'][str(dimensions)]
    if sorted(r['seed'] for r in white_seeds) != list(ROOTS):
        raise ValueError('Missing or repeated PCG white seeds')
    white_means = []
    for seed in white_seeds:
        entries = seed['reset']
        if sorted(r['start'] for r in entries) != list(STARTS):
            raise ValueError('Missing or repeated PCG white windows')
        white_means.append(np.mean([r['pooled_rmse'] for r in entries], axis=0))
    values['PCG white'] = np.asarray(white_means)
    if cprks is not None:
        if tuple(cprks['reset_ages']) != AGES:
            raise ValueError('Unexpected PCG-offset Weyl history ages')
        seeds = cprks['results'][str(dimensions)]
        if sorted(r['seed'] for r in seeds) != list(ROOTS):
            raise ValueError('Missing or repeated PCG-offset Weyl seeds')
        seed_means = []
        for seed in seeds:
            entries = seed['reset']
            if sorted(r['start'] for r in entries) != list(STARTS):
                raise ValueError('Missing or repeated PCG-offset Weyl windows')
            seed_means.append(np.mean([r['pooled_rmse'] for r in entries], axis=0))
        values['PCG-offset Weyl'] = np.asarray(seed_means)
    if gsa is not None:
        if dimensions != 1 or tuple(gsa['reset_ages']) != AGES:
            raise ValueError('GSA baseline is available only for scalar history ages')
        gsa_entries = gsa['reset_results']
        if sorted(r['start'] for r in gsa_entries) != list(STARTS) or any(r['sampler'] != 'gsa' for r in gsa_entries):
            raise ValueError('Missing or repeated GSA windows')
        values['GSA'] = np.asarray([r['pooled_rmse'] for r in gsa_entries])
    if ign is not None:
        if dimensions != 1 or tuple(ign['reset_ages']) != AGES:
            raise ValueError('IGN figure baseline is available only for scalar history ages')
        entries = ign['results']['1']['reset']
        if sorted(r['start'] for r in entries) != list(STARTS):
            raise ValueError('Missing or repeated IGN windows')
        values['Animated IGN'] = np.asarray([r['pooled_rmse'] for r in entries])
    if any(a.shape != (4, 4) or not np.isfinite(a).all() or (a < 0).any() for a in values.values()):
        raise ValueError('Unexpected or invalid RMSE matrix')
    return {name: {'mean': a.mean(axis=0), 'low': a.min(axis=0), 'high': a.max(axis=0)}
            for name, a in values.items()}


def draw():
    vc = read('vc-weyl-baseline.json')
    stbn = read('stbn-baseline.json')
    white = read('white-baseline.json')
    cprks = read('cprks-baseline.json')
    panels = [collect(read('one-value-quantized.json'), vc, stbn, white, 1, read('gsa-baseline.json'), read('ign-baseline.json'), cprks),
              collect(read('two-value-quantized.json'), vc, stbn, white, 2, cprks=cprks)]
    plt.rcParams.update({'font.family': 'DejaVu Sans', 'font.size': 10,
                         'svg.hashsalt': 'bhsn-short-history-v1', 'axes.spines.top': False,
                         'axes.spines.right': False, 'svg.fonttype': 'none'})
    fig, axes = plt.subplots(1, 2, figsize=(10, 5.6), sharex=True, sharey=True)
    styles = {'HSN': ('#235d9f', 'o'), 'FAST': ('#b4332d', 's'), 'V&C + Weyl': ('#357b49', '^'), 'STBN': ('#8750a2', 'D'), 'GSA': ('#c77816', 'X'), 'PCG white': ('#333333', 'P'), 'Animated IGN': ('#008b8b', 'v'), 'PCG-offset Weyl': ('#d15a9f', 'p')}
    for ax, data, title in zip(axes, panels, ('One value · 10 integrands', 'Two values · 14 integrands')):
        for name, series in data.items():
            color, marker = styles[name]
            ax.fill_between(AGES, series['low'], series['high'], color=color, alpha=.14, linewidth=0)
            ax.plot(AGES, series['mean'], label=name, color=color, marker=marker, markersize=5, linewidth=1.8, linestyle='--' if name == 'PCG white' else '-')
        ax.set_xscale('log', base=2)
        ax.set_xticks(AGES, [str(n) for n in AGES])
        ax.set_ylim(0, .125)
        ax.set_title(title, loc='left', fontweight='bold', pad=9)
        ax.set_xlabel('Frames since reset')
        ax.grid(axis='y', color='#d9d9d9', linewidth=.65)
        ax.set_axisbelow(True)
    axes[0].set_ylabel('Pooled RMSE (lower is better)')
    handles, labels = axes[0].get_legend_handles_labels()
    labels = [label + ' (1D only)' if label in ('GSA', 'Animated IGN') else label for label in labels]
    fig.legend(handles, labels, loc='lower center', bbox_to_anchor=(.5, .165), ncol=4, frameon=False, fontsize=9, handlelength=1.7, columnspacing=1.0)
    fig.suptitle('Short-history error on development flat fields', x=.1, ha='left', fontsize=14, fontweight='bold')
    fig.text(.1, .855, '8-bit output · normalized EMA α = 0.1 · Gaussian σ = 1 · 128 × 128', fontsize=10)
    fig.text(.1, .09, 'Lines: mean pooled RMSE. Bands: range, not confidence intervals. HSN, PCG white and PCG-offset Weyl: four seed means;\nFAST, STBN, GSA: one fixed atlas; V&C: one fixed mask; IGN: one deterministic sequence. Four correlated starts.', fontsize=9, linespacing=1.35)
    fig.text(.1, .03, 'Sources: one-value-quantized.json, two-value-quantized.json, vc-weyl-baseline.json,\nstbn-baseline.json, gsa-baseline.json, white-baseline.json, ign-baseline.json, cprks-baseline.json · No parity claim.', fontsize=8, color='#454545')
    fig.subplots_adjust(left=.1, right=.975, top=.79, bottom=.34, wspace=.13)
    target = HERE / 'figures'
    target.mkdir(exist_ok=True)
    svg = target / 'short-history-development.svg'
    fig.savefig(svg, metadata={'Date': None})
    svg.write_text('\n'.join(line.rstrip() for line in svg.read_text(encoding='utf-8').splitlines()) + '\n', encoding='utf-8', newline='\n')
    fig.savefig(target / 'short-history-development.png', dpi=200, metadata={'Software': 'Matplotlib'})
    plt.close(fig)


if __name__ == '__main__':
    draw()
