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
