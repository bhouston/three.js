// The pieces of the edit that surround the diagrams. Each returns HTML and records its tweens on `tl`,
// the timeline of the whole video, in seconds. A length in a tween is in pixels at 1080p times `tl.scale`.

import { BACKDROP, C } from './draw.js';

const escape = ( text ) => String( text ).replace( /&/g, '&amp;' ).replace( /</g, '&lt;' ).replace( />/g, '&gt;' );
const number = ( value ) => + value.toFixed( 3 );

// The ground of a card is that of a diagram.
const sheet = `<svg class="dg" viewBox="0 0 1920 1080">${ BACKDROP }</svg>`;

const timing = ( id, start, duration, z ) => `id="${ id }" class="clip overlay" data-start="${ number( start ) }" data-duration="${ number( duration ) }" data-track-index="${ z }" style="z-index: ${ z }"`;

// Fades the child of a timed element in and out.
function fade( tl, selector, start, duration ) {

	const time = Math.min( 0.3, duration / 3 );

	tl.fromTo( selector, { opacity: 0, x: - 24 * tl.scale }, { opacity: 1, x: 0, duration: time, ease: 'power2.out' }, start );
	tl.to( selector, { opacity: 0, duration: time, ease: 'power2.in' }, start + duration - time - 0.04 );

}

export function audio( { id, src, start, duration } ) {

	return `<audio id="${ id }" class="clip" src="${ src }" data-start="${ number( start ) }" data-duration="${ number( duration ) }" data-track-index="20" data-volume="1"></audio>`;

}

// A full-frame card with a title, a small line above it and a line below it.
export function title( { id, text, kicker = '', sub = '', start, duration }, tl ) {

	fade( tl, `#${ id } .card-box`, start, duration );

	return `<div ${ timing( id, start, duration, 9 ) }><div class="overlay card">${ sheet }<div class="card-box title"><h4>${ escape( kicker ) }</h4><h1>${ escape( text ) }</h1><p>${ escape( sub ) }</p></div></div></div>`;

}

// A full-frame card with the sections of the video: those before `current` are grey and `current` is marked.
export function agenda( { id, sections, current, start, duration }, tl ) {

	fade( tl, `#${ id } .card-box`, start, duration );

	const rows = sections.map( ( text, i ) => `<li${ i < current ? ' class="done"' : i === current ? ' class="now"' : '' }><b>${ i + 1 }</b>${ escape( text ) }</li>` ).join( '' );

	return `<div ${ timing( id, start, duration, 9 ) }><div class="overlay card">${ sheet }<ol class="card-box agenda">${ rows }</ol></div></div>`;

}

// The mark in the bottom right corner, for the whole video.
export function brand( { text, duration } ) {

	return `<div ${ timing( 'brand', 0, duration, 14 ) }><div class="brand">${ escape( text ) }</div></div>`;

}

// The number of the section of the agenda and its name, at the top left.
export function section( { id, number: index, text, start, duration }, tl ) {

	fade( tl, `#${ id } .section-box`, start, duration );

	return `<div ${ timing( id, start, duration, 11 ) }><div class="section-box"><h4>Part ${ index }</h4><h2>${ escape( text ) }</h2></div></div>`;

}

// One line of the voiceover. A word lights up while it is said, and stays bright after it.
export function caption( { id, words, start, duration }, tl ) {

	const spans = words.map( ( { word, time }, i ) => {

		tl.set( `#${ id }-w${ i }`, { color: C.sun }, time );
		if ( i + 1 < words.length ) tl.set( `#${ id }-w${ i }`, { color: C.ink }, words[ i + 1 ].time );

		return `<span id="${ id }-w${ i }">${ escape( word ) }</span>`;

	} ).join( ' ' );

	return `<div ${ timing( id, start, duration, 15 ) } data-track-kind="captions"><div class="overlay caption"><p>${ spans }</p></div></div>`;

}
