import { publish } from './three-coverage.js';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import ts from 'typescript';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { verifyWithAssumptions, type Assumptions, type Report } from '@verifyscript/core';

const proofs: Assumptions[] = [];
const diagnostics: Report['diagnostics'] = [];
const math = (path: string) => path.startsWith('math' + sep);

// Z3's WebAssembly heap is bounded and can retain memory across files.
// Each batch gets a fresh solver process. No batch may silently disappear.
if (process.argv[2] === '--batch') {
  const report = await verifyWithAssumptions(process.argv.slice(3), {
    isolated: true,
    numericMode: 'float64',
  });
  process.stdout.write(JSON.stringify(report));
} else {
  const root = '../src';
  const paths = readdirSync(root, { recursive: true, encoding: 'utf8' })
    .filter((path) => path.endsWith('.js'))
    .toSorted();
  checkGroup(root, 'Math', paths.filter(math));
  checkGroup(
    root,
    'Outside math',
    paths.filter((path) => !math(path)),
  );
  publish(root, paths, proofs, diagnostics);
}

function checkGroup(root: string, label: string, paths: string[]) {
  let postconditions = 0;
  let totalAccessors = 0;
  let accessorConditions = 0;
  const files: string[] = [];
  const expected: string[] = [];
  let total = 0;
  for (const path of paths) {
    const start = total,
      before = postconditions;
    let tagged = 0;
    const file = join(root, path);
    const text = readFileSync(file, 'utf8');
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.ES2022, true);
    if (/@(?:requires|ensures|decreases)\b/.test(text)) files.push(file);
    for (const statement of source.statements) {
      const owner = ts.isClassDeclaration(statement) ? statement : undefined;
      for (const node of owner?.members ?? [statement]) {
        if ((ts.isGetAccessorDeclaration(node) || ts.isSetAccessorDeclaration(node)) && node.body) {
          totalAccessors++;
          const count = ts.getJSDocTags(node).filter((tag) => tag.tagName.text === 'ensures').length;
          if (count) {
            accessorConditions += count;
            const kind = ts.isGetAccessorDeclaration(node) ? 'get' : 'set';
            expected.push(owner!.name?.text + '.' + kind + '.' + node.name.getText());
            console.log(`Contract in ${path}: ${kind} ${node.name.getText()}, ${count} postconditions`);
          }
          continue;
        }
        if (!(ts.isMethodDeclaration(node) || ts.isFunctionDeclaration(node)) || !node.body) continue;
        total++;
        const count = ts.getJSDocTags(node).filter((tag) => tag.tagName.text === 'ensures').length;
        if (count) {
          tagged++;
          postconditions += count;
          const prefix = owner ? owner.name?.text + '.' : '';
          expected.push(prefix + node.name?.getText());
        }
      }
    }
    if (before !== postconditions)
      console.log(
        `Contracts in ${path}: ${tagged}/${total - start} declarations, ${postconditions - before} postconditions`,
      );
  }
  if (!expected.length) throw new Error('No postconditions found. Check out the annotated Three.js branch.');
  const report: Report = { verified: [], diagnostics: [] };
  const size = 3;
  for (let i = 0; i < files.length; i += size) {
    const batch = files.slice(i, i + size);
    console.log('Checking ' + batch.map((f) => relative(root, f)).join(', '));
    const output = execFileSync(
      process.execPath,
      ['--import', 'tsx', fileURLToPath(import.meta.url), '--batch', ...batch],
      { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 },
    );
    const result: Report & { assumptions: Assumptions[] } = JSON.parse(output);
    proofs.push(...result.assumptions);
    diagnostics.push(...result.diagnostics);
    report.verified.push(...result.verified);
    report.diagnostics.push(...result.diagnostics);
  }
  for (const name of report.verified) console.log('✓ ' + name);
  for (const d of report.diagnostics) {
    console.error(`${relative(process.cwd(), d.file)}:${d.line}:${d.column}  ${d.message}`);
    if (d.counterexample) console.error(d.abstract ? 'Abstract model' : 'Counterexample', d.counterexample);
  }
  const accessors = report.verified.filter((name) => /\.(get|set)\./.test(name)).length;
  console.log(`${label} (${accessorConditions} postconditions): ${accessors}/${totalAccessors} accessors verified`);
  const count = report.verified.length - accessors;
  console.log(
    `${label} (${postconditions} postconditions): ${count}/${total} functions and methods verified (${((100 * count) / total).toFixed(1)}%), ${report.diagnostics.length} diagnostics`,
  );
  // publish() compares every declaration with the reviewed baseline and sets the exit code.
}
