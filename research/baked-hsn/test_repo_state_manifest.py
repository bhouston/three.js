"""Read-only repository state capture tests using mocked git-dedup output."""
import importlib.util
import pathlib
import tempfile
import unittest

spec = importlib.util.spec_from_file_location('repo_state', pathlib.Path(__file__).with_name('repo_state_manifest.py'))
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class RepositoryStateTest(unittest.TestCase):
    def test_capture_and_detect_staged_untracked_mutations(self):
        with tempfile.TemporaryDirectory() as directory:
            root = pathlib.Path(directory).resolve()
            (root / 'new.txt').write_bytes(b'one')
            state = {'staged': b'index1', 'worktree': b'work1', 'status': b'?? new.txt\0'}
            def run(path, *args):
                if args[:2] == ('rev-parse', '--show-toplevel'):
                    return (str(root) + '\n').encode()
                if args[:2] == ('rev-parse', '--verify'):
                    return (('a' * 40) + '\n').encode()
                if args[0] == 'cat-file': return b'commit\n'
                if args[0] == 'submodule': return b''
                if args[0] == 'status': return state['status']
                if args[:2] == ('diff', '--cached'): return state['staged']
                if args[0] == 'diff': return state['worktree']
                if args[0] == 'ls-files': return b'new.txt\0'
                raise AssertionError(args)
            first = module.collect(root, run)
            self.assertEqual(first, module.collect(root, run))
            state['staged'] = b'index2'
            self.assertNotEqual(first, module.collect(root, run))
            state['staged'] = b'index1'
            (root / 'new.txt').write_bytes(b'two')
            self.assertNotEqual(first, module.collect(root, run))

    def test_reject_submodule_and_unsafe_name(self):
        with tempfile.TemporaryDirectory() as directory:
            root = pathlib.Path(directory).resolve()
            def run(path, *args):
                if args[:2] == ('rev-parse', '--show-toplevel'): return (str(root) + '\n').encode()
                if args[:2] == ('rev-parse', '--verify'): return (('a' * 40) + '\n').encode()
                if args[0] == 'cat-file': return b'commit\n'
                if args[0] == 'submodule': return b' abc nested\n'
                raise AssertionError(args)
            with self.assertRaisesRegex(ValueError, 'Submodules'):
                module.collect(root, run)


if __name__ == '__main__':
    unittest.main()
