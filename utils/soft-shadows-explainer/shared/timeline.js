// Records the tweens of a video as the script of one GSAP timeline, `tl`. A diagram gets a view of it that
// starts when the diagram does and reaches only the elements of that diagram.

const number = ( value ) => + value.toFixed( 3 );

export class Timeline {

	/**
	 * @param {number} [scale=1] - The size of the frame, as a fraction of 1920 by 1080.
	 */
	constructor( scale = 1 ) {

		this.scale = scale;
		this.offset = 0;
		this.prefix = '';
		this.lines = [];
		this.shown = new Set();

	}

	// The timeline of one diagram: its times start at `offset` and its selectors are those of the diagram.
	view( offset, prefix ) {

		return Object.assign( Object.create( this ), { offset, prefix } );

	}

	select( selector ) {

		if ( this.prefix === '' ) return selector;

		return selector.split( ',' ).map( ( part ) => `#${ this.prefix } ${ part.trim().replace( /#([\w-]+)/g, `#${ this.prefix }-$1` ) }` ).join( ', ' );

	}

	emit( method, selector, vars, at ) {

		this.lines.push( `tl.${ method }( ${ JSON.stringify( this.select( selector ) ) }, ${ vars.map( ( value ) => JSON.stringify( value ) ).join( ', ' ) }, ${ number( this.offset + at ) } );` );
		return this;

	}

	fromTo( selector, from, to, at ) {

		return this.emit( 'fromTo', selector, [ from, to ], at );

	}

	to( selector, vars, at ) {

		return this.emit( 'to', selector, [ vars ], at );

	}

	set( selector, vars, at ) {

		return this.emit( 'set', selector, [ vars ], at );

	}

	/**
	 * Fades elements in at `at`. An element that is shown is hidden until then.
	 * `y` and `x` are a distance it moves in from, `stagger` is the seconds between the elements of the selector.
	 */
	show( selector, at, { duration = 0.4, x = 0, y = 0, stagger = 0, scale } = {} ) {

		const key = this.select( selector ), to = { opacity: 1, x: 0, y: 0, duration, stagger, ease: 'power2.out' };

		if ( scale !== undefined ) Object.assign( to, { scale: 1, transformOrigin: '50% 50%' } );

		if ( this.shown.has( key ) ) return this.to( selector, to, at );

		this.shown.add( key );
		return this.fromTo( selector, { opacity: 0, x, y, ...( scale !== undefined ? { scale, transformOrigin: '50% 50%' } : {} ) }, to, at );

	}

	hide( selector, at, { duration = 0.3, stagger = 0 } = {} ) {

		return this.to( selector, { opacity: 0, duration, stagger, ease: 'power2.in' }, at );

	}

	// Draws the stroke of elements made with `draw: true`.
	draw( selector, at, { duration = 0.6, stagger = 0, ease = 'power1.inOut' } = {} ) {

		return this.fromTo( selector, { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration, stagger, ease }, at );

	}

	// Counts the number in an element from `from` to `to`. `step` is what it is rounded to.
	count( selector, at, from, to, { duration = 1, step = 1, ease = 'power1.out' } = {} ) {

		// only the first count of an element sets its number before its time
		const key = 'count ' + this.select( selector ), first = ! this.shown.has( key );

		this.shown.add( key );
		return this.fromTo( selector, { textContent: from }, { textContent: to, duration, ease, snap: { textContent: step }, immediateRender: first }, at );

	}

	// Moves the bar of a block of code from draw.js to line `index`, over `lines` lines. `index` null hides it.
	highlight( block, index, at, lines = 1 ) {

		const selector = `#${ block.id }-hl`;

		if ( index === null ) return this.to( selector, { opacity: 0, duration: 0.25 }, at );

		return this.to( selector, { opacity: 1, y: block.lineY( index ) - block.lineY( 0 ), height: block.lineH * lines, duration: 0.3, ease: 'power2.out' }, at );

	}

	// Calls attention to elements that are shown: they grow by `amount` and return.
	pulse( selector, at, { amount = 1.12, duration = 0.5 } = {} ) {

		return this.to( selector, { keyframes: [ { scale: amount }, { scale: 1 } ], transformOrigin: '50% 50%', duration, ease: 'power1.inOut' }, at );

	}

}
