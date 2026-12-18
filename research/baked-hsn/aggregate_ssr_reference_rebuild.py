"""Aggregate four separately timed renderer-bound SSR reference captures.

Usage: python aggregate_ssr_reference_rebuild.py TREE OUTPUT DIR1 DIR2 DIR3 DIR4
"""
import json
import math
import pathlib
import sys

from bound_ssr_manifest import HERE, build
from timed_ssr_reference_rebuild import check_tree, sha


def aggregate(tree, directories):
    if len(directories) != 4 or len({p.resolve() for p in directories}) != 4:
        raise ValueError('Four distinct seed directories required')
    original_raw = (HERE / 'bound-ssr-reference.json').read_bytes()
    original = json.loads(original_raw)
    old = json.loads((HERE / 'ssr-reference-manifest.json').read_text(encoding='utf8'))
    if original['checked_source_sha256'] != old['provenance']['reported_source_hashes']:
        raise ValueError('Bound manifest source inventory differs from pinned historical inventory')
    check_tree(tree, original)
    fresh = build(tree, directories, original['checked_source_sha256'])
    reports = []
    for seed, directory in enumerate(directories, 1):
        name = f'white_4096_s{seed}'
        expected_names = {name + s for s in ('.json', '_mean.f32', '_last.f32')} | {'rebuild-timing.json'}
        if {p.name for p in directory.iterdir()} != expected_names:
            raise ValueError(f'Seed {seed}: unexpected directory inventory')
        report_raw = (directory / 'rebuild-timing.json').read_bytes()
        report = json.loads(report_raw)
        elapsed = report['elapsed_seconds']
        if (report['seed'] != seed or not isinstance(report['conditions'], str) or not report['conditions'].strip()
                or isinstance(elapsed, bool) or not isinstance(elapsed, (int, float)) or not math.isfinite(elapsed)
                or elapsed < 0 or report['under_600_seconds'] is not (elapsed < 600)
                or report['bound_manifest_sha256'] != sha(original_raw)):
            raise ValueError(f'Seed {seed}: invalid timing report')
        expected_files = {}
        for suffix in ('.json', '_mean.f32', '_last.f32'):
            filename = name + suffix
            actual = fresh['files'][filename]
            expected_files[filename] = {**actual, 'matches_bound_reference': actual == original['files'][filename]}
        if report['files'] != expected_files:
            raise ValueError(f'Seed {seed}: capture differs from timing report')
        reports.append({'seed': seed, 'seconds': elapsed, 'under_600_seconds': elapsed < 600,
                        'conditions': report['conditions'], 'timing_report_sha256': sha(report_raw),
                        'matches_bound_reference': {k: v['matches_bound_reference'] for k, v in expected_files.items()}})
    check_tree(tree, original)
    if (HERE / 'bound-ssr-reference.json').read_bytes() != original_raw:
        raise ValueError('Bound manifest changed during aggregation')
    return {'schema': 'ssr-reference-rebuild-aggregate-v1', 'reference_manifest': fresh,
            'bound_manifest_sha256': sha(original_raw), 'seeds': reports,
            'sum_capture_seconds': sum(row['seconds'] for row in reports),
            'all_seeds_under_600_seconds': all(row['under_600_seconds'] for row in reports),
            'timing_limitations': 'Sum of separate seed observations; excludes interpreter startups, report writes, gaps between runs, aggregation and its serialization. Not a measured end-to-end wall clock.',
            'provenance_limitations': 'Metadata/source integrity checks do not prove capture-to-source binding, full dependency graph, physical hardware attestation, independent seeds, or ground truth.'}


def main():
    if len(sys.argv) != 7:
        raise SystemExit(__doc__)
    tree, output, *directories = map(pathlib.Path, sys.argv[1:])
    result = aggregate(tree, directories)
    with output.open('x', encoding='utf8') as stream:
        json.dump(result, stream, indent=2, allow_nan=False)
        stream.write('\n')
    print(json.dumps({'output': str(output), 'sum_capture_seconds': result['sum_capture_seconds'],
                      'all_seeds_under_600_seconds': result['all_seeds_under_600_seconds']}))


if __name__ == '__main__':
    main()
