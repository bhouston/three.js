"""Pinned procedural HSN adapter for candidate_flatfield.py."""
import hashlib
import importlib.util


def make_sampler(root):
    path = root / 'analysis/temporal/noises.py'
    raw = path.read_bytes().replace(b'\r\n', b'\n')
    if hashlib.sha256(raw).hexdigest() != 'a55bda4bc77d9a729fb82ab32ea5c26de143b5fdedcaf9cbac07655d0479906d':
        raise ValueError('HSN sampler source differs from pinned version')
    spec = importlib.util.spec_from_file_location('candidate_reference_noises', path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return lambda dimensions, root_seed, x, y, frames: module.hsn(x, y, frames, dimensions, seed=root_seed)
