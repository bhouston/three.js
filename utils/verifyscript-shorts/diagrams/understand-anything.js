// The Understand-Anything case study: https://verifyscript.org/docs/case-studies/understand-anything

import { C, group, line, path, rect } from '../shared/draw.js';
import { head, mono, plate, stamp, story } from '../shared/scenes.js';

// packages/core/src/analyzer/layer-detector.ts
const isPatternSegment = ( segment, pattern ) => segment === pattern || segment === pattern + 's';

// The part of normalizeNodeId that gives a step its ID: the path of the file stands where the name of the flow belongs.
const stepId = ( file, step ) => `step:${ file }:${ file }:${ step }`;

export default function ( d ) {

	const { tl } = d, { show, pop, shake, cover, hook, grid, why, end } = story( d );

	if ( isPatternSegment( 'entities', 'entity' ) || ! isPatternSegment( 'entitys', 'entity' ) ) throw new Error( 'The plural of entity is found.' );

	cover( { bugs: 51, project: 'Understand-Anything' } );
	hook( {
		title: 'IS THIS THE PLURAL?',
		source: [ '/**', ' * @ensures implies(', ' *   pattern === "entity"', ' *   && segment === "entities",', ' *   result)', ' */', 'function isPatternSegment(', '  segment, pattern) {', '  return segment === pattern', '    || segment === pattern + "s";', '}' ],
		rule: [ 1, 4 ],
		output: [ '"entities", "entity"', [ ' → false', C.fn ]],
	} );

	// entity + s
	const adds = d.cue( 'The code just' ), looks = d.cue( 'So it\'s looking' ), hard = d.cue( 'English is hard' );

	show( 'plural', adds, { ground: C.ink, title: 'JUST ADD AN S', label: 'isPatternSegment' },
		head( 440, 720, 'ENTITY', 230, C.paper ), group( 's', [ head( 890, 720, '+S', 230, C.yellow ) ] ),
		group( 'entitys', [ plate( 540, 900, 'entitys/', { w: 860, h: 190, size: 130, fill: C.red } ) ] ),
		group( 'folder', [ mono( 540, 1100, 'src/entities/user.ts', 62, C.paper ), mono( 540, 1180, 'not in the data layer', 48, C.fn ) ] ),
		stamp( 'hard', 540, 620, 'ENGLISH IS HARD', { size: 150 } ),
	);
	pop( '#s', adds + 0.5 ); pop( '#entitys', looks ); tl.show( '#folder', looks + 0.7 ); pop( '#hard', hard );

	grid( { contracts: 109, functions: 1122 } );
	why( { proof: '✓ 1,398 core tests pass', got: 'These bugs' } );

	// Two flows with a step of the same name
	const both = d.cue( 'Checkout and signup' ), one = d.cue( 'they become one' );

	if ( stepId( 'src/a.ts', 'validate' ) !== 'step:src/a.ts:src/a.ts:validate' ) throw new Error( 'The two steps keep their names.' );

	const flow = ( id, x, name, fill ) => [ line( x, 600, x, 1080, { stroke: '#40516a', sw: 10 } ), plate( x, 560, name, { w: 400, h: 120, size: 90, font: head, fill, ink: C.ink } ), plate( x, 1100, 'done', { w: 260, h: 90, size: 46, fill: '#1b283d' } ), group( id, [ plate( x, 820, 'validate', { w: 380, h: 120, size: 60, fill, ink: C.ink } ) ] ) ];

	show( 'merge', both, { ground: C.midnight, title: 'TWO STEPS BECOME ONE', label: 'normalizeNodeId' },
		flow( 'left', 280, 'CHECKOUT', C.yellow ), flow( 'right', 800, 'SIGNUP', '#9ecbff' ),
		group( 'same', [ plate( 540, 820, 'validate', { w: 420, h: 150, size: 70, fill: C.red } ) ] ),
		group( 'same-id', [ mono( 540, 1260, stepId( 'src/a.ts', 'validate' ), 46, C.fn ) ] ),
	);
	tl.to( '#left', { x: 260, opacity: 0, duration: 0.45, ease: 'power2.in' }, one );
	tl.to( '#right', { x: - 260, opacity: 0, duration: 0.45, ease: 'power2.in' }, one );
	pop( '#same', one + 0.35 ); tl.show( '#same-id', one + 0.5 );

	// An answer with a code fence in one of its texts
	const answer = d.cue( 'If the model' ), fence = d.cue( 'mentions a code' ), away = d.cue( 'the whole answer is' );

	show( 'fence', answer, { ground: C.paper, title: 'ANSWER LOST', label: 'parseFileAnalysisResponse' },
		group( 'null', [ head( 540, 910, 'NULL', 400, C.red ) ] ),
		group( 'json', [
			rect( 70, 480, 940, 640, { fill: C.ink, rx: 12 } ),
			[ '{', '  "fileSummary":', '    "Parses ``` fences",', '  "tags": ["markdown"],', '  "complexity": "simple"', '}' ].map( ( row, k ) => mono( 120, 580 + k * 92, row, 54, k === 2 ? C.good : C.paper, { anchor: 'start' } ) ),
			group( 'mark', [ rect( 498, 692, 120, 88, { stroke: C.red, sw: 10, rx: 8 } ) ] ),
		] ),
	);
	pop( '#mark', fence ); tl.to( '#json', { scale: 0.05, rotation: 200, opacity: 0, transformOrigin: '50% 50%', duration: 0.6, ease: 'power2.in' }, away ); tl.fromTo( '#null', { opacity: 0 }, { opacity: 1, duration: 0.2 }, away + 0.5 );

	// The arrow of an import
	const lesson = d.cue( 'And the lesson' ), flip = d.cue( 'flip an import' ), seems = d.cue( 'so the file' );
	const file = ( x, name, fill ) => group( undefined, [ rect( x - 130, 640, 260, 330, { fill, rx: 16 } ), head( x, 890, name, 260, C.ink ) ] );

	show( 'arrow', lesson, { ground: C.red, title: 'WHO IMPORTS WHOM?', label: 'buildLanguageLessonPrompt' },
		file( 220, 'A', C.paper ), file( 860, 'B', C.yellow ),
		group( 'import', [ line( 400, 805, 640, 805, { stroke: C.paper, sw: 22 } ), path( 'M 610 745 L 680 805 L 610 865', { stroke: C.paper, sw: 22 } ), line( 400, 805, 400, 805, { stroke: C.paper, sw: 22 } ) ] ),
		group( 'truth', [ plate( 540, 1090, 'the code: A imports B', { w: 860, size: 52 } ) ] ), group( 'claim', [ plate( 540, 1230, 'the prompt: B imports A', { w: 860, size: 52, fill: C.yellow, ink: C.ink } ) ] ),
	);
	tl.show( '#truth', lesson + 0.2 ); tl.to( '#import', { rotation: 180, transformOrigin: '50% 50%', duration: 0.5, ease: 'back.out(1.6)' }, flip ); pop( '#claim', seems ); shake( '#arrow', seems );

	end();

}
