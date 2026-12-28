const navy = '#0c2d52', blue = '#173e69', ink = '#eef6ff', dim = '#9dc0e6';
const sun = '#ffd84d', ice = '#7fe7ff', violet = '#c9a4ff', green = '#8df0a0', red = '#ff8a7a';
const palette = [ sun, ice, violet, green, red ];
const clamp = x => Math.min( 1, Math.max( 0, x ) );
const smooth = x => clamp( x ) ** 2 * ( 3 - 2 * clamp( x ) );
const titles = {
	mip: 'A clipped mipmap', dense: 'One big grid', levels: 'Double the spacing', cost: 'The same reach',
	snap: 'Snap to the world', wrap: 'Reuse the empty slot', rate: 'Only update the new slice',
	probes: 'What does a probe see?', cone: 'Voxel cone tracing', pages: 'Shadow map pages', wall: 'The thin wall problem'
};

export function draw( c, { id, t, duration, cue, script, section, maps } ) {

	const progress = t / duration;
	const after = ( word, length = 0.8 ) => smooth( ( t - cue( word ) ) / length );
	function box( x, y, w, h, color ) {

		c.fillStyle = color;
		c.fillRect( x, y, w, h );

	}

	function path( points, color, width = 0 ) {

		c.beginPath();
		for ( const [ x, y ] of points ) c.lineTo( x, y );
		if ( width ) {

			c.strokeStyle = color;
			c.lineWidth = width;
			c.stroke();

		} else {

			c.fillStyle = color;
			c.fill();

		}

	}

	function dot( x, y, r, color ) {

		c.beginPath();
		c.arc( x, y, r, 0, 7 );
		c.fillStyle = color;
		c.fill();

	}

	function label( text, x, y, size = 26, color = ink, align = 'left', font = 'Menlo' ) {

		c.textAlign = align;
		c.font = 'bold ' + size + 'px "' + font + '"';
		c.fillStyle = color;
		c.fillText( text, x, y );

	}

	const big = ( text, x, y, size = 68, color = ink ) => label( text, x, y, size, color, 'left', 'DIN Condensed' );
	function grid( x, y, size, n, color, fill = navy ) {

		box( x, y, size, size, fill );
		for ( let i = 0; i <= n; i ++ ) {

			const d = size * i / n;
			box( x + d, y, 1, size, color + '88' );
			box( x, y + d, size, 1, color + '88' );

		}

		c.lineWidth = 3;
		c.strokeStyle = color;
		c.strokeRect( x, y, size, size );

	}

	function tag( text ) {

		box( 52, 52, 45 + text.length * 16, 64, '#061c34ed' );
		label( text, 74, 94, 26, sun );

	}

	// Transparent overlays for the camera shots.
	if ( id === 'title' ) {

		if ( t > 5.6 ) return;
		c.globalAlpha = 1 - smooth( ( t - 4.8 ) / 0.8 );
		const shade = c.createLinearGradient( 0, 0, 1280, 0 );
		shade.addColorStop( 0, '#041931ed' );
		shade.addColorStop( 0.56, '#04193189' );
		shade.addColorStop( 1, '#04193113' );
		box( 0, 0, 1280, 720, shade );
		c.shadowColor = '#071c35';
		c.shadowBlur = 12;
		big( 'Clipmaps Are', 74, 265, 141 );
		big( 'Awesome', 74, 428, 186, sun );
		big( script.subtitle, 79, 519, 76 );
		label( 'BEN HOUSTON', 82, 607, 26, ice );
		c.translate( 967, 358 );
		c.rotate( - 0.105 + t * 0.014 );
		for ( let i = 4; i >= 0; i -- ) {

			const size = 404 / 2 ** ( 4 - i );
			grid( - size / 2, - size / 2, size, 6, palette[ i ], '#061e38bb' );

		}

		return;

	}

	if ( section ) {

		const { sections } = script;
		const pad = n => String( n ).padStart( 2, '0' );
		const [ first, second ] = sections[ section - 1 ][ 1 ].split( '\n' );
		box( 0, 0, 1280, 720, '#071f3c' );
		for ( let i = 0; i < 19; i ++ ) {

			box( i * 40, 0, 1, 720, '#123050' );
			box( 0, i * 40, 720, 1, '#123050' );

		}

		label( 'CHAPTER ' + pad( section ) + '  /  ' + pad( sections.length ), 76, 179, 26, sun );
		big( first, 72, 320, 83 );
		big( second, 72, 415, 83, ice );
		box( 76, 485, 535, 5, blue );
		box( 76, 485, 535 * ( section - 1 + progress ) / sections.length, 5, sun );
		for ( let i = 0; i < sections.length; i ++ ) {

			const y = 138 + i * 74, active = i + 1 === section;
			if ( active ) box( 674, y - 41, 555, 62, sun );
			label( pad( i + 1 ), 700, y, 24, active ? navy : ice );
			label( sections[ i ][ 0 ], 764, y, 29, active ? navy : dim );

		}

		return;

	}

	if ( id === 'open' ) {

		const fine = t < cue( 'This one' );
		const color = fine ? red : green;
		box( 0, 0, 1280, 720, '#05132870' );
		const x = 310, y = 350;
		if ( fine ) grid( x - 212, y - 212, 424, 32, color, '#071c37bb' );
		else for ( let i = 4; i >= 0; i -- ) {

			const size = 424 / 2 ** ( 4 - i );
			grid( x - size / 2, y - size / 2, size, 8, palette[ i ], '#071c37b0' );

		}

		c.shadowColor = '#041321';
		c.shadowBlur = 16;
		big( fine ? '34 GB' : '42 MB', 615, 403, 198, color );
		label( fine ? 'ONE UNIFORM GRID' : 'FIVE NESTED GRIDS', 625, 472, 32 );
		if ( t > cue( 'Same distance' ) ) label( '10 cm nearby   /   205 m across', 627, 534, 25, ice );

	} else if ( id === 'terrain' ) {

		if ( progress > 0.68 ) {

			c.globalAlpha = smooth( ( progress - 0.68 ) * 7 );
			c.shadowColor = '#061e36';
			c.shadowBlur = 13;
			big( 'Small nearby', 73, 521, 76 );
			label( 'Larger in the distance', 80, 571, 28, sun );

		}

	} else if ( id === 'gi' ) {

		tag( progress < 0.63 ? 'Direct sunlight' : 'Sun + sky + bounced light' );

	} else if ( id === 'particles' ) {

		if ( progress < 0.44 ) tag( 'Signed distance field' );

	} else if ( id === 'sun' ) {

		if ( progress > 0.72 ) tag( 'Penumbra' );

	} else if ( id === 'split' ) {

		if ( progress > 0.18 && progress < 0.76 ) tag( 'Probe spacing   ' + 2 ** Math.floor( ( progress - 0.18 ) / 0.145 ) + '×' );
		else if ( progress >= 0.76 ) tag( 'Split radiance cascades' );

	} else if ( id === 'end' ) {

		if ( progress > 0.72 ) {

			c.globalAlpha = smooth( ( progress - 0.72 ) * 18 );
			box( 0, 0, 1280, 720, '#051328a6' );
			big( 'What would you put', 114, 310, 110 );
			big( 'in a clipmap?', 114, 426, 110, sun );
			label( script.brand, 118, 514, 30, ice );

		}

	} else {

		if ( id === 'snap' && t < 5.4 ) return;
		if ( id === 'pages' && t < 3.7 ) return;
		box( 0, 0, 1280, 720, id === 'cost' ? '#03152b9e' : navy );
		for ( let i = 0; id !== 'cost' && i < 33; i ++ ) {

			box( i * 40, 0, 1, 720, blue );
			box( 0, i * 40, 1280, 1, blue );

		}

		box( 72, 44, 7, 49, sun );
		big( titles[ id ], 100, 88, 52 );

	}

	if ( id === 'mip' ) {

		for ( let i = 0; i < 3; i ++ ) {

			const size = 364;
			const x = 72 + 386 * i, y = 340 - size / 2;
			c.globalAlpha = smooth( ( t - 2 * i ) / 0.75 );
			c.imageSmoothingEnabled = false;
			c.drawImage( maps[ i ], x, y, size, size );
			const side = size * ( 1 - ( 1 - 0.25 * 2 ** i ) * after( 'window', 1.6 ) );
			c.strokeStyle = palette[ i ];
			c.lineWidth = 6;
			c.strokeRect( x + ( size - side ) / 2, y + ( size - side ) / 2, side, side );
			label( [ 'Fine', 'Half resolution', 'Quarter resolution' ][ i ], x, 573, 24, palette[ i ] );
			c.globalAlpha = 1;

		}

		label( '1998   /   Tanner, Migdal & Jones', 1180, 90, 22, dim, 'right' );

	} else if ( id === 'levels' || id === 'pages' ) {

		const pages = id === 'pages';
		if ( pages && t < cue( 'A fine map' ) ) {

			// Side view of the first depth seen along two rays from the sun.
			box( 125, 502, 1020, 35, dim );
			box( 221, 300, 300, 35, ink );
			box( 221, 497, 300, 24, '#051429' );
			for ( const x of [ 370, 908 ] ) {

				dot( x, 165, 37, sun );
				const hit = x === 370 ? 300 : 502;
				box( x - 3, 203, 6, hit - 203, sun );
				dot( x, hit, 10, sun );
				if ( x === 370 ) for ( let y = 342; y < 490; y += 18 ) box( x - 2, y, 4, 9, red );

			}

			label( 'First hit', 396, 272, 25, sun );
			label( 'In shadow', 370, 587, 29, red, 'center' );
			label( 'In sunlight', 908, 587, 29, sun, 'center' );
			return;

		}

		const words = pages ? [ 'A fine', 'Coarser', 'across the landscape' ] : [ 'Now', 'Double', 'Then fifty', 'A hundred', 'And finally' ];
		for ( let i = words.length - 1; i >= 0; i -- ) {

			let level = 0;
			for ( const word of words.slice( 1 ) ) level += after( word, 0.75 );
			const s = 442 / 2 ** Math.max( 0, level - i );
			c.globalAlpha = after( words[ i ], 0.75 );
			grid( 347 - s / 2, 350 - s / 2, s, 8, palette[ i ] );
			label( pages ? [ 'Near', 'Middle', 'Far' ][ i ] : 'L' + i + '    ' + ( 12.8 * 2 ** i ).toFixed( 1 ) + ' m', 692, 220 + i * 74, 38, palette[ i ] );
			if ( pages && t > cue( 'Split' ) ) {

				for ( let j = 0; j < 8; j ++ ) box( 347 + ( j - 4 ) * s / 8, 350 + ( Math.floor( j / 2 ) - 2 ) * s / 8, s / 8, s / 8, palette[ i ] + 'aa' );

			}

			c.globalAlpha = 1;

		}

		dot( 347, 350, 5, ink );
		if ( ! pages || t > cue( 'Split' ) ) label( pages ? 'Filled = requested pages' : '128³ cells per level', 692, 573, 27, dim );

	} else if ( id === 'dense' || id === 'cost' ) {

		const cost = id === 'cost';
		if ( cost ) {

			for ( let i = 4; i >= 0; i -- ) {

				const size = 442 / 2 ** ( 4 - i );
				grid( 347 - size / 2, 350 - size / 2, size, 8, palette[ i ] );

			}

		} else for ( let i = 15; i >= 0; i -- ) {

			const z = i * ( 6 + 4 * smooth( progress * 2 ) );
			grid( 88 + z, 280 - z * 0.85, 296, 12, red, navy + '35' );

		}

		c.globalAlpha = cost ? 1 : after( 'along each' );
		label( cost ? '5 × 128³ cells' : '2,048³ cells', 650, 223, 40, ink );
		c.globalAlpha = after( cost ? 'take just' : 'four bytes' );
		big( cost ? '41.9 MB' : '34.4 GB', 640, 390, 138, cost ? green : red );
		c.globalAlpha = after( cost ? 'over eight' : 'over eight billion' );
		label( cost ? '34.4 GB ÷ 819' : '8.59 billion cells', 650, 461, 35, sun );
		c.globalAlpha = 1;
		label( '10 cm near   /   204.8 m across', 650, 539, 25, dim );

	} else if ( id === 'snap' || id === 'wrap' ) {

		const snap = id === 'snap';
		const move = snap ? 1.8 * after( 'Watch', 5 ) : after( 'write eight' ) + after( 'Nine goes' );
		const step = Math.floor( move );
		label( 'WORLD COLUMNS', 100, 174, 24, ice );
		for ( let i = 0; i < 10; i ++ ) {

			const x = 100 + 106 * i;
			box( x, 199, 102, 102, i >= step && i < step + 8 ? blue : '#061e36' );
			label( i, x + 51, 264, 34, i >= 8 ? green : ink, 'center' );

		}

		box( 100 + step * 106, 300, 844, 6, ice );
		dot( 524 + move * 106, 327, 13, sun );
		label( 'TEXTURE SLOTS', 100, 410, 24, sun );
		for ( let i = 0; i < 8; i ++ ) {

			const x = 100 + i * 106;
			box( x, 435, 102, 88, i < step ? green : blue );
			label( i < step ? i + 8 : i, x + 51, 490, 32, i < step ? navy : ink, 'center' );
			label( i, x + 51, 555, 22, dim, 'center' );

		}

		if ( ! snap ) {

			label( 'x mod 8', 989, 488, 34, sun );
			if ( step > 0 ) label( ( 7 + step ) + ' → ' + ( step - 1 ), 989, 545, 34, green );
			const transfer = move - step;
			if ( transfer > 0 ) {

				const x = 151 + 106 * ( 8 + step - 8 * transfer );
				const y = 251 + 228 * transfer;
				dot( x, y, 34, green );
				label( step + 8, x, y + 11, 32, navy, 'center' );

			}

		}

	} else if ( id === 'rate' ) {

		const step = t * 3;
		if ( t > cue( 'we average' ) ) label( '1 + ½ + ¼ + ⅛ + 1/16 = 1.9375 slices per step', 180, 596, 25, ink );
		for ( let i = 0; i < 5; i ++ ) {

			const y = 142 + 90 * i;
			label( 'L' + i, 96, y + 38, 30, palette[ i ] );
			for ( let j = 0; j < 32; j ++ ) box( 180 + 25 * j, y, 22, 53, j === Math.floor( step / 2 ** i ) % 32 ? palette[ i ] : blue );
			label( '1 / ' + 2 ** i, 1030, y + 38, 29, palette[ i ] );

		}

	} else if ( id === 'probes' ) {

		const move = after( 'step sideways', 1.4 );
		const x = 737 - move * 277;
		const y = 512;
		path( [[ 676, 210 ], [ 838, 117 ], [ 971, 210 ]], dim );
		box( 215, 324, 447, 32, ink );
		box( 854, 324, 225, 32, ink );
		label( 'Doorway', 882, 308, 24, ice );
		if ( t > cue( 'distant mountain' ) ) {

			path( [[ 737, y ], [ 838, 173 ]], green, 4 );
			dot( 737, y, 15, green );
			label( 'Visible', 737, y + 66, 27, green, 'center' );

		}

		const hit = x + ( 838 - x ) * ( y - 356 ) / ( y - 173 );
		const blocked = hit < 662;
		path( [[ x, y ], blocked ? [ hit, 356 ] : [ 838, 173 ] ], blocked ? red : sun, 5 );
		dot( x, y, 18, ice );
		label( 'Light probe', 95, y + 10, 28, ice );
		label( blocked ? 'Blocked' : 'Visible', x, y + 66, 27, blocked ? red : sun, 'center' );
		return;

	} else if ( id === 'cone' ) {

		box( 1156, 139, 34, 466, red );
		label( 'Red wall', 949, 115, 25, red );
		box( 70, 285, 30, 170, ink );
		path( [[ 100, 370 ], [ 1156, 141 ], [ 1156, 602 ]], '#523855' );
		const extent = after( 'cone', 3 );

		for ( let i = 0; i < 5; i ++ ) {

			const r = 14 * 1.85 ** i;
			const x = 100 + 5.2 * r;
			const color = palette[ i ];
			if ( extent > i / 5 ) grid( x - r, 370 - r, r * 2, 2, color );
			dot( x, 370, 6, color );

		}

		dot( 1156 - 1056 * ( t / 2 % 1 ), 370, 10, red );
		label( 'Surface', 88, 475, 25, ice );
		label( 'Wider samples', 770, 631, 26, sun );

	} else if ( id === 'wall' ) {

		for ( let i = 0; i < 3; i ++ ) {

			const x = 72 + i * 391, n = i === 0 ? 16 : 4;
			const size = 340 / n;
			grid( x, 187, 340, n, dim );
			for ( let row = 0; row < n; row ++ ) {

				const y = row * size;
				if ( i === 2 && t >= cue( 'Mark every' ) ) box( x + 170, 187 + y, size, size, green + 'ac' );
				if ( i === 0 && ( row < 9 || row > 10 ) ) box( x + 170, 187 + y, size, size, ice );
				for ( let col = 0; col < n; col ++ ) dot( x + ( col + 0.5 ) * size, 187 + y + size / 2, 2.6, ink );

			}

			box( x + 175, 187, 13, 191, dim );
			box( x + 175, 421, 13, 106, dim );
			const leak = i === 1 && t > cue( 'miss' );
			box( x + 10, 318, leak ? 317 : 161, 6, sun );
			label( [ 'Fine grid', 'Centre sample', 'Any overlap' ][ i ], x, 156, 27, palette[ i ] );
			if ( leak ) label( 'Light leak', x, 576, 25, red );
			if ( i === 2 && t > cue( 'But the doorway' ) ) label( 'Door sealed', x, 576, 25, red );

		}

	}

}
