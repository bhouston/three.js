// Property suggestions keyed to Three.js class and method names. Core only
// ships name-independent rules. Pass these to suggestProperties for Three.js.
import ts from 'typescript';
import { writeSpanSuggester, type PropertyProposal, type PropertySuggester } from '@verifyscript/core';

/** Three.js math rules, followed by the core write-span rule for other indexed writes. */
export const threeSuggester: PropertySuggester = (input) => {
  const { node, owner, name, params, numeric, identifiers: ids, writes } = input;
  const [a, b, c] = params;
  const out: PropertyProposal[] = [];
  function add(property: string, domain: string, relational = false) {
    out.push({ property, domain, relational });
  }
  if (params.length === 3 && numeric && params.some((p) => ids.has(p))) {
    if (name === 'clamp')
      add(
        `!(${b} <= ${c}) || Number.isNaN(${a}) || (${b} <= result && result <= ${c})`,
        'Ordered bounds and non-NaN input, exact',
      );
    if (name === 'lerp')
      for (const [i, end] of [a, b].entries())
        add(
          `!Number.isFinite(${a}) || !Number.isFinite(${b}) || ${c} !== ${i} || result === ${end}`,
          'Finite endpoints, exact numeric equality',
        );
    if (name === 'inverseLerp')
      out.push({
        property: `!Number.isFinite(${a}) || ${a} === 0 || ${a} !== -${b} || ${c} !== 0 || result === 0.5`,
        domain: 'Distinct finite symmetric endpoints at zero, exact',
        probe: `Object.is(${a}, -1e308) && Object.is(${b}, 1e308) && Object.is(${c}, 0)`,
      });
  }

  if (
    name === 'getCenter' &&
    a &&
    params.length === 1 &&
    ids.has(a) &&
    ids.has('min') &&
    ids.has('max') &&
    /^Box[23]$/.test(owner)
  ) {
    const axes = owner === 'Box2' ? ['x', 'y'] : ['x', 'y', 'z'];
    const ordered = axes.map((k) => `old(this.min.${k}) <= old(this.max.${k})`).join(' && ');
    for (const k of axes)
      add(
        `!(${ordered}) || (old(this.min.${k}) <= ${a}.${k} && ${a}.${k} <= old(this.max.${k}))`,
        'Nonempty box, inclusive bounds on each axis',
      );
  }
  if (name === 'containsPoint' && owner === 'Sphere' && a && params.length === 1 && ids.has(a) && ids.has('radius'))
    out.push({
      property:
        '!result || this.radius < 0 || ' +
        ['x', 'y', 'z']
          .map((k) => `(${a}.${k} - this.center.${k} <= this.radius && this.center.${k} - ${a}.${k} <= this.radius)`)
          .join(' && '),
      domain: 'Accepted point within each axis bound for nonnegative radius, binary64 subtraction',
      probe: [
        'Object.is(this.radius, 1e200)',
        ...['x', 'y', 'z'].flatMap((axis) => [`Object.is(this.center.${axis}, 0)`, `Object.is(${a}.${axis}, 2e200)`]),
      ].join(' && '),
    });
  for (const p of params)
    if (writes.has(p)) {
      const requires = ts
        .getJSDocTags(node)
        .filter((t) => t.tagName.text === 'requires')
        .map((t) => t.comment);
      const length = requires
        .map((s) => typeof s === 'string' && /^(\w+)\.length\s*===\s*(\d+)$/.exec(s.trim()))
        .find((m) => m && m[1] === p);
      const width = Number(/^Vector([234])$/.exec(owner)?.[1]);
      const start = requires
        .map((s) => typeof s === 'string' && /^(\w+)\s*===\s*(\d+)$/.exec(s.trim()))
        .find((m) => m && m[1] === b);
      if (name === 'toArray' && b && p === a && width && length && start && +length[2]! <= 32) {
        for (let i = 0; i < +length[2]!; i++)
          if (i < +start[2]! || i >= +start[2]! + width)
            add(
              `Object.is(${p}[${i}], old(${p}[${i}]))`,
              'Integer offset and fixed buffer length, SameValue outside the vector span',
            );
      } else out.push(...writeSpanSuggester({ ...input, params: [p] }));
    }
  if (/^Vector[234]$/.test(owner)) {
    const axes = 'xyzw'.slice(0, Number(owner.at(-1))).split('');
    if (name === 'copy' && a && params.length === 1 && ids.has(a))
      for (const k of axes)
        add(`Object.is(this.${k}, old(${a}.${k}))`, 'All components including NaN and signed zero, SameValue');
    if (name === 'normalize' && !params.length)
      add('The result has unit length', 'Finite nonzero vector, absolute error <= 1e-12', true);
    if (name === 'clone' && !params.length)
      add('The result is distinct and preserves every component', 'SameValue on each component', true);
    if (name === 'toArray' && a && writes.has(a))
      add(
        'fromArray(toArray(v)) preserves every component',
        'Fresh ordinary array, same valid offset, SameValue',
        true,
      );
    if (name === 'add' && a && params.length === 1 && ids.has(a))
      add(
        `add(${a}).sub(${a}) restores the input`,
        'Distinct finite operands with components in [-1,1], absolute error <= 1e-15 per component',
        true,
      );
  }
  if (/^Matrix[234]$/.test(owner) && !params.length) {
    if (name === 'transpose') add('Two transposes restore every entry', 'SameValue on each entry', true);
    if (name === 'invert')
      add(
        'The input times its inverse equals identity',
        'Finite nonsingular matrix with condition number <= 10, absolute error <= 1e-12 per entry',
        true,
      );
  }
  return out;
};

/** Suggesters for Three.js sources. They replace the core default list. */
export const threeSuggesters: readonly PropertySuggester[] = [threeSuggester];
