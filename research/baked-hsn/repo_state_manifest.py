"""Record or verify Git commit, tracked edits and untracked non-ignored files.

Usage: python repo_state_manifest.py {record|verify} MANIFEST LABEL=CHECKOUT [LABEL=CHECKOUT ...]
The manifest must be outside all checked worktrees.
"""
import base64
import hashlib
import json
import os
import pathlib
import re
import subprocess
import sys


def digest(data):
    return hashlib.sha256(data).hexdigest()


def command(root, *args):
    executable = 'git-dedup.cmd' if os.name == 'nt' else 'git-dedup'
    env = dict(os.environ, GIT_OPTIONAL_LOCKS='0')
    return subprocess.run([executable, '-C', str(root), *args], check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE, env=env).stdout


def collect(root, run=command):
    root = pathlib.Path(root).resolve(strict=True)
    top = pathlib.Path(os.fsdecode(run(root, 'rev-parse', '--show-toplevel')).strip()).resolve()
    if top != root:
        raise ValueError('Checkout path must be the worktree root')
    head = run(root, 'rev-parse', '--verify', 'HEAD').decode('ascii').strip()
    if run(root, 'cat-file', '-t', head).strip() != b'commit' or not re.fullmatch(r'[0-9a-f]{40,64}', head):
        raise ValueError('Invalid commit identity')
    submodules = run(root, 'submodule', 'status', '--recursive')
    if submodules.strip():
        raise ValueError('Submodules need independent recursive state verification')
    status = run(root, 'status', '--porcelain=v1', '-z', '--untracked-files=all', '--ignore-submodules=none')
    staged = run(root, 'diff', '--cached', '--binary', '--no-ext-diff', '--no-textconv', '--no-renames', 'HEAD', '--')
    worktree = run(root, 'diff', '--binary', '--no-ext-diff', '--no-textconv', '--no-renames', 'HEAD', '--')
    names = run(root, 'ls-files', '--others', '--exclude-standard', '-z')
    untracked = {}
    for entry in names.split(b'\0'):
        if not entry:
            continue
        name = os.fsdecode(entry)
        relative = pathlib.PurePosixPath(name.replace('\\', '/'))
        if relative.is_absolute() or '..' in relative.parts:
            raise ValueError('Unsafe untracked file path')
        path = root.joinpath(*relative.parts)
        if path.is_symlink():
            raw = os.fsencode(os.readlink(path))
            untracked[name] = {'type': 'symlink', 'sha256': digest(raw)}
        elif path.is_file():
            raw = path.read_bytes()
            untracked[name] = {'type': 'file', 'bytes': len(raw), 'sha256': digest(raw)}
        else:
            raise ValueError(f'Untracked non-file or nested checkout: {name}')
    if head != run(root, 'rev-parse', '--verify', 'HEAD').decode('ascii').strip() or status != run(root, 'status', '--porcelain=v1', '-z', '--untracked-files=all', '--ignore-submodules=none'):
        raise ValueError('Repository changed while collecting state')
    return {'head': head, 'status_porcelain_v1_z_base64': base64.b64encode(status).decode('ascii'),
            'staged_diff_sha256': digest(staged), 'worktree_diff_sha256': digest(worktree), 'untracked': untracked,
            'scope': 'Git tracked/index diff and non-ignored untracked files; ignored files and complete runtime dependencies are not covered'}


def main():
    if len(sys.argv) < 4 or sys.argv[1] not in ('record', 'verify'):
        raise SystemExit(__doc__)
    mode, manifest_path = sys.argv[1], pathlib.Path(sys.argv[2]).resolve()
    roots = {}
    for item in sys.argv[3:]:
        name, separator, path = item.partition('=')
        if not separator or not re.fullmatch(r'[a-z][a-z0-9_-]*', name) or name in roots:
            raise ValueError('Expected unique LABEL=CHECKOUT entries')
        root = pathlib.Path(path).resolve(strict=True)
        if manifest_path == root or root in manifest_path.parents:
            raise ValueError('Manifest must be outside every checked worktree')
        roots[name] = root
    result = {'schema': 'worktree-state-v1', 'repositories': {name: collect(root) for name, root in sorted(roots.items())}}
    if mode == 'record':
        with manifest_path.open('x', encoding='utf8') as file:
            json.dump(result, file, indent=2, allow_nan=False)
            file.write('\n')
    elif result != json.loads(manifest_path.read_text(encoding='utf8')):
        raise ValueError('Repository state changed')
    print(json.dumps({'status': 'recorded' if mode == 'record' else 'verified', 'repositories': list(result['repositories'])}))


if __name__ == '__main__':
    main()
