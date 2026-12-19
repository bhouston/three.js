"""Pinned PCG white sampler for candidate_flatfield.py (root argument is salt)."""
import hashlib
import importlib.util


def make_sampler(root):
    source = root / 'analysis/temporal/noises.py'
    if hashlib.sha256(source.read_bytes().replace(b'\r\n', b'\n')).hexdigest() != 'a55bda4bc77d9a729fb82ab32ea5c26de143b5fdedcaf9cbac07655d0479906d':
        raise ValueError('White sampler source differs from pinned version')
    spec = importlib.util.spec_from_file_location('candidate_reference_white', source)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return lambda dimensions, root_seed, x, y, frames: module.white(x, y, frames, dimensions, salt=root_seed)
