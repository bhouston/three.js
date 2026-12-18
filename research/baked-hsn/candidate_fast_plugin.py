"""Pinned FAST atlas sampler for candidate_flatfield.py (seed argument ignored)."""
import hashlib
import importlib.util


def make_sampler(root):
    source = root / 'analysis/temporal/noises.py'
    atlas = root / 'textures/fast/gauss1-ema01-spatio-temporal.png'
    if hashlib.sha256(source.read_bytes().replace(b'\r\n', b'\n')).hexdigest() != 'a55bda4bc77d9a729fb82ab32ea5c26de143b5fdedcaf9cbac07655d0479906d':
        raise ValueError('FAST sampler source differs from pinned version')
    if hashlib.sha256(atlas.read_bytes()).hexdigest() != '2f720e87953d2f013a17e5ed13649aeddbee93ba913da90c4c87b4f2d7bdad11':
        raise ValueError('FAST atlas differs from pinned version')
    spec = importlib.util.spec_from_file_location('candidate_reference_fast', source)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return lambda dimensions, root_seed, x, y, frames: module.fast(x, y, frames, dimensions)
