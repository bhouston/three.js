import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, appendFileSync } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';
import ts from 'typescript';
import type { Assumptions, Diagnostic } from '@verifyscript/core';

type Proof = Pick<Assumptions, 'file' | 'name'>;
function blocker(d: Diagnostic) {
  if (/explicit loop (invariant|decreases clause)/i.test(d.message)) return 'MISSING_INVARIANT';
  if (d.counterexample) return 'COUNTEREXAMPLE';
  if (/timeout|timed out|inconclusive solver/i.test(d.message)) return 'SOLVER_TIMEOUT';
  if (/missing invariant|start the body with invariant|requires.*invariant/i.test(d.message))
    return 'MISSING_INVARIANT';
  if (/library|Math\.|external call/i.test(d.message)) return 'UNSUPPORTED_LIBRARY_CALL';
  if (/receiver|object|field|method|alias|constructor/i.test(d.message)) return 'UNSUPPORTED_OBJECT_MODEL';
  if (/unsupported|syntax|unexpected token/i.test(d.message)) return 'UNSUPPORTED_SYNTAX';
  return 'UNCLASSIFIED';
}

export function inventory(path: string, text: string, proofs: Proof[], diagnostics: Diagnostic[]) {
  const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const rows = [];
  const ids = new Set<string>();
  const line = (offset: number) => source.getLineAndCharacterOfPosition(offset).line + 1;
  for (const statement of source.statements) {
    const owner = ts.isClassDeclaration(statement) ? statement : undefined;
    for (const node of owner?.members ?? [statement]) {
      const kind = ts.isConstructorDeclaration(node)
        ? 'constructor'
        : ts.isMethodDeclaration(node)
          ? 'method'
          : ts.isFunctionDeclaration(node)
            ? 'function'
            : ts.isGetAccessorDeclaration(node)
              ? 'get'
              : ts.isSetAccessorDeclaration(node)
                ? 'set'
                : undefined;
      if (!kind || !ts.isFunctionLike(node)) continue;
      const member = ts.isConstructorDeclaration(node) ? 'constructor' : (node.name?.getText() ?? '<anonymous>');
      const name = [owner?.name?.text, kind === 'get' || kind === 'set' ? kind : undefined, member]
        .filter(Boolean)
        .join('.');
      const isStatic = ts.getModifiers(node)?.some((m) => m.kind === ts.SyntaxKind.StaticKeyword);
      const id = path + '#' + (isStatic ? 'static ' : '') + name;
      if (ids.has(id)) throw new Error('Duplicate declaration ' + id);
      ids.add(id);
      const tags = ts.getJSDocTags(node).filter((t) => t.tagName.text === 'ensures');
      const contract = tags.some(
        (t) =>
          !/^\s*(?:[\w$]+\s*:\s*)?(?:\(\s*)*true(?:\s*\))*\s*;?\s*$/.test(ts.getTextOfJSDocComment(t.comment) ?? '') &&
          t.comment,
      );
      const start = line(node.getStart());
      const errors = diagnostics.filter((d) => d.line >= line(node.getStart(source, true)) && d.line <= line(node.end));
      const blockers = [...new Set(errors.map(blocker))];
      const verified = proofs.some((p) => p.name.split(' (')[0] === name);
      const status =
        kind === 'constructor' || isStatic || !node.name || !ts.isIdentifier(node.name)
          ? 'EXCLUDED'
          : !contract
            ? 'MISSING_CONTRACT'
            : (blockers[0] ?? (verified ? 'VERIFIED' : 'UNCHECKED'));
      rows.push({
        id,
        path,
        kind,
        line: start,
        status,
        secondary: blockers.filter((b) => b !== status),
        diagnostics: errors.map((d) => d.message),
      });
    }
  }
  return rows;
}
type Row = ReturnType<typeof inventory>[number];
export function compare(previous: string[], rows: Row[]) {
  const before = new Set(previous);
  const after = new Set(rows.filter((r) => r.status === 'VERIFIED').map((r) => r.id));
  return {
    unlocked: [...after].filter((id) => !before.has(id)).toSorted(),
    regressed: [...before].filter((id) => !after.has(id)).toSorted(),
  };
}
function counts(rows: Row[], key: (row: Row) => string) {
  const result: Record<string, Record<string, number>> = Object.create(null);
  for (const row of rows) {
    const group = (result[key(row)] ??= {});
    group[row.status] = (group[row.status] ?? 0) + 1;
  }
  return result;
}

const rejectedPrefix = 'rejected: ';

export function publish(root: string, paths: string[], proofs: Proof[], diagnostics: Diagnostic[]) {
  const hash = createHash('sha256');
  const rows = paths.flatMap((path) => {
    const file = resolve(root, path);
    const text = readFileSync(file, 'utf8');
    const relative = path.split(sep).join('/');
    hash.update(relative + '\0' + text + '\0');
    return inventory(
      relative,
      text,
      proofs.filter((p) => resolve(p.file) === file),
      diagnostics.filter((d) => resolve(d.file) === file),
    );
  });
  const digest = hash.digest('hex');
  const [revision, expected, ...previous] = readFileSync(new URL('./three-baseline.txt', import.meta.url), 'utf8')
    .trim()
    .split(/\r?\n/);
  // Tagged declarations the checker currently rejects are listed with a prefix,
  // so a newly rejected one still fails the check. NodeMaterialInstance.customProgramCacheKey is one because it reads the
  // version of a NodeMaterial. NodeMaterialInstance, another subclass of Material, makes that field an accessor.
  const rejected = rows
    .filter((r) => !['VERIFIED', 'EXCLUDED', 'MISSING_CONTRACT'].includes(r.status))
    .map((r) => rejectedPrefix + r.id)
    .toSorted();
  const newlyRejected = rejected.filter((line) => !previous.includes(line));
  const changes = compare(
    previous.filter((line) => !line.startsWith(rejectedPrefix)),
    rows,
  );
  const byDirectory = counts(rows, (r) => dirname(r.path));
  const byFile = counts(rows, (r) => r.path);
  const out = 'coverage/three';
  mkdirSync(out, { recursive: true });
  const verified = rows
    .filter((r) => r.status === 'VERIFIED')
    .map((r) => r.id)
    .toSorted();
  writeFileSync(out + '/baseline.txt', [revision, digest, ...verified, ...rejected, ''].join('\n'));
  const results = { revision: digest === expected ? revision : null, digest, byDirectory, byFile, changes, rows };
  writeFileSync(out + '/results.json', JSON.stringify(results, null, 2));
  // Keep local reports usable without a server. Escape markup from the source
  // inventory so no declaration can close the embedded JSON element.
  const template = readFileSync(new URL('./three-report.html', import.meta.url), 'utf8');
  writeFileSync(
    out + '/index.html',
    template.replace('REPORT_JSON', () => JSON.stringify(results).replaceAll('<', '\\u003c')),
  );
  const report = [
    '## Three.js verification',
    digest === expected ? revision : 'Source differs from the pinned baseline',
    verified.length + ' verified out of ' + rows.length + ' inventory entries including exclusions.',
    ...Object.entries(changes).flatMap(([label, ids]) => [
      '',
      '### ' + label + ' (' + ids.length + ')',
      ...ids.map((id) => '- `' + id + '`'),
    ]),
    '',
    '| Directory | Verified | Total |',
    '| --- | ---: | ---: |',
    ...Object.entries(byDirectory).map(
      ([dir, c]) => '| ' + dir + ' | ' + (c.VERIFIED ?? 0) + ' | ' + Object.values(c).reduce((a, b) => a + b, 0) + ' |',
    ),
    '',
  ].join('\n');
  writeFileSync(out + '/changes.md', report);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, report);
  console.log(report.slice(0, 400));
  if (expected !== digest || changes.regressed.length || newlyRejected.length) {
    for (const line of newlyRejected) console.error('Newly ' + line);
    console.error('Review coverage/three/changes.md and the source pin before updating the baseline.');
    process.exitCode = 1;
  }
}
