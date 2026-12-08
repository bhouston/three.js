// The reusable pieces of an edit. Each returns the HTML of a visual and pushes its tweens, as lines
// of script on the main timeline `tl`, in seconds of the video. `s` scales a length at 1080p to the frame.

const escape = ( text ) => String( text ).replace( /&/g, '&amp;' ).replace( /</g, '&lt;' ).replace( />/g, '&gt;' );
const number = ( value ) => + value.toFixed( 3 );

const timing = ( id, start, duration, z ) => `id="${ id }" class="clip overlay" data-start="${ number( start ) }" data-duration="${ number( duration ) }" data-track-index="${ z }" style="z-index: ${ z }"`;

// Fades the child of a clip in and out.
function fade( tweens, selector, start, duration, from = '' ) {

	const time = Math.min( 0.3, duration / 3 );

	tweens.push( `tl.fromTo( '${ selector }', { opacity: 0${ from } }, { opacity: 1, x: 0, y: 0, duration: ${ time }, ease: 'power2.out' }, ${ number( start ) } );` );
	tweens.push( `tl.to( '${ selector }', { opacity: 0, duration: ${ time }, ease: 'power2.in' }, ${ number( start + duration - time - 0.04 ) } );` );

}

export function clip( { id, src, start, duration, mediaStart = 0, rate = 1, z = 1 } ) {

	return `<video id="${ id }" class="clip" src="${ src }" data-start="${ number( start ) }" data-duration="${ number( duration ) }" data-media-start="${ number( mediaStart ) }" data-playback-rate="${ number( rate ) }" data-track-index="${ z }" style="z-index: ${ z }" muted playsinline></video>`;

}

export function audio( { id, src, start, duration } ) {

	return `<audio id="${ id }" class="clip" src="${ src }" data-start="${ number( start ) }" data-duration="${ number( duration ) }" data-track-index="20" data-volume="1"></audio>`;

}

// A full-frame card with a title, a small line above it and a line below it.
export function title( { id, text, kicker = 'three.js · real-time global illumination', sub = '', start, duration }, tweens ) {

	fade( tweens, `#${ id } .card-box`, start, duration, ', x: -24 * s' );

	return `<div ${ timing( id, start, duration, 9 ) }><div class="overlay card"><div class="card-box title"><h4>${ escape( kicker ) }</h4><h1>${ escape( text ) }</h1><p>${ escape( sub ) }</p></div></div></div>`;

}

// A full-frame card with the sections of the video: those before `current` are grey and `current` is marked.
export function agenda( { id, sections, current, start, duration }, tweens ) {

	fade( tweens, `#${ id } .card-box`, start, duration, ', x: -24 * s' );

	const rows = sections.map( ( text, i ) => `<li${ i < current ? ' class="done"' : i === current ? ' class="now"' : '' }><b>${ i + 1 }</b>${ escape( text ) }</li>` ).join( '' );

	return `<div ${ timing( id, start, duration, 9 ) }><div class="overlay card"><ol class="card-box agenda">${ rows }</ol></div></div>`;

}

// The mark in the bottom right corner, for the whole video.
export function brand( { text, duration } ) {

	return `<div ${ timing( 'brand', 0, duration, 14 ) }><div class="brand">${ escape( text ) }</div></div>`;

}

// The number of the section of the agenda and the name of the topic, at the top left.
export function section( { id, number, text, start, duration }, tweens ) {

	fade( tweens, `#${ id } .section-box`, start, duration, ', x: -24 * s' );

	return `<div ${ timing( id, start, duration, 11 ) }><div class="section-box">${ number ? `<b>${ number }</b>` : '' }${ escape( text ) }</div></div>`;

}

// A lower-third label.
export function label( { id, text, sub = '', start, duration }, tweens ) {

	fade( tweens, `#${ id } .label-box`, start, duration, ', x: -24 * s' );

	return `<div ${ timing( id, start, duration, 12 ) }><div class="label-box"><h2>${ escape( text ) }</h2>${ sub ? `<p>${ escape( sub ) }</p>` : '' }</div></div>`;

}

// One line of the voiceover.
export function caption( { id, text, start, duration } ) {

	return `<div ${ timing( id, start, duration, 15 ) } data-track-kind="captions"><div class="overlay caption"><span>${ escape( text ) }</span></div></div>`;

}

// A note on a point of the picture: a fixed [ x, y ] in 0..1, or the positions of an anchor per frame of a clip.
export function callout( { id, text, start, duration, positions, width, height }, tweens ) {

	const x = positions.map( ( position ) => number( position[ 0 ] * width ) ), y = positions.map( ( position ) => number( position[ 1 ] * height ) );

	fade( tweens, `#${ id } .callout-box`, start, duration );
	tweens.push( `tl.set( '#${ id } .callout', { x: ${ x[ 0 ] }, y: ${ y[ 0 ] } }, 0 );` );

	if ( positions.length > 1 ) tweens.push( `tl.to( '#${ id } .callout', { keyframes: { x: ${ JSON.stringify( x ) }, y: ${ JSON.stringify( y ) }, ease: 'none' }, duration: ${ number( duration ) }, ease: 'none' }, ${ number( start ) } );` );

	return `<div ${ timing( id, start, duration, 13 ) } data-layout-allow-overflow><div class="callout-box overlay"><div class="callout"><i></i><u></u><span>${ escape( text ) }</span></div></div></div>`;

}

// Two clips of the same shot with a line that moves between them: `left` shows left of the line.
export function wipe( { id, left, right, labels = [], start, duration, mediaStart = 0, rate = 1, from = 0.15, to = 0.85, width }, tweens ) {

	const inset = ( split ) => `inset( 0 ${ number( ( 1 - split ) * 100 ) }% 0 0 )`;
	const time = number( duration - 0.6 );

	tweens.push( `tl.fromTo( '#${ id }-top', { clipPath: '${ inset( from ) }' }, { clipPath: '${ inset( to ) }', duration: ${ time }, ease: 'power1.inOut' }, ${ number( start + 0.3 ) } );` );
	tweens.push( `tl.fromTo( '#${ id }-line', { x: ${ number( from * width ) } }, { x: ${ number( to * width ) }, duration: ${ time }, ease: 'power1.inOut' }, ${ number( start + 0.3 ) } );` );

	return [
		clip( { id: `${ id }-right`, src: right, start, duration, mediaStart, rate, z: 2 } ),
		`<div id="${ id }-top" class="wipe-top" style="z-index: 3; clip-path: ${ inset( from ) }">${ clip( { id: `${ id }-left`, src: left, start, duration, mediaStart, rate, z: 3 } ) }</div>`,
		`<div ${ timing( `${ id }-ui`, start, duration, 10 ) }><div id="${ id }-line" class="wipe-line"></div>`,
		`<div class="wipe-tag left">${ escape( labels[ 0 ] ?? '' ) }</div><div class="wipe-tag right">${ escape( labels[ 1 ] ?? '' ) }</div></div>`
	].join( '\n' );

}

// A diagram: a sub-composition of the video, at diagrams/<name>.html.
export function diagram( { name, start, duration, width, height } ) {

	return `<div id="${ name }" class="clip" data-composition-id="${ name }" data-composition-src="compositions/${ name }.html" data-start="${ number( start ) }" data-duration="${ number( duration ) }" data-track-index="8" data-track-kind="graphics" data-width="${ width }" data-height="${ height }" style="z-index: 8"></div>`;

}

// A line of text at a point of the picture, `point` in 0..1 from the top left, in one of the colors of the look: a legend or a note without a leader.
export function tag( { id, text, point, color = 'ink', start, duration }, tweens ) {

	fade( tweens, `#${ id } .tag`, start, duration );

	return `<div ${ timing( id, start, duration, 13 ) }><div class="tag" style="left: ${ number( point[ 0 ] * 100 ) }%; top: ${ number( point[ 1 ] * 100 ) }%; color: var( --${ color } )">${ escape( text ) }</div></div>`;

}

// A key at the top left, below the section: `items` are [ color, text ] swatches, and `ramp` a list of CSS colors drawn as a gradient between the two `ends`.
export function legend( { id, text = '', items = [], ramp, ends = [], start, duration }, tweens ) {

	fade( tweens, `#${ id } .legend-box`, start, duration, ', x: -24 * s' );

	const rows = items.map( ( [ color, name ] ) => `<p><i style="background: ${ color }"></i>${ escape( name ) }</p>` ).join( '' );
	const bar = ramp ? `<p>${ escape( ends[ 0 ] ?? '' ) }<u style="background: linear-gradient( 90deg, ${ ramp.join( ', ' ) } )"></u>${ escape( ends[ 1 ] ?? '' ) }</p>` : '';

	return `<div ${ timing( id, start, duration, 12 ) }><div class="legend-box">${ text ? `<h3>${ escape( text ) }</h3>` : '' }${ rows }${ bar }</div></div>`;

}
