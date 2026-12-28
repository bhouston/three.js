const navy = '#0c2d52', blue = '#173e69', ink = '#eef6ff', dim = '#9dc0e6';
const sun = '#ffd84d', ice = '#7fe7ff', violet = '#c9a4ff', green = '#8df0a0', red = '#ff8a7a';
const palette = [ sun, ice, violet, green, red ];
const clamp = x => Math.min( 1, Math.max( 0, x ) );
const smooth = x => clamp( x ) ** 2 * ( 3 - 2 * clamp( x ) );
const titles = {
	mip: 'A clipped mipmap', dense: 'One big grid', levels: 'Double the spacing', cost: 'The same reach',
	snap: 'Snap to the world', wrap: 'Reuse the empty slot', rate: 'Only update the new slice',
	cone: 'Voxel cone tracing', pages: 'Shadow map pages', wall: 'The thin wall problem'
};

export function draw( c, { id, t, duration, cue, brand, maps } ) {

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
	if ( id === 'open' ) {

		if ( t < 7.9 ) {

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
			if ( t > 5.2 ) label( '10 cm nearby   /   205 m across', 627, 534, 25, ice );

		}

	} else if ( id === 'terrain' ) {

		if ( progress > 0.68 ) {

			c.globalAlpha = smooth( ( progress - 0.68 ) * 7 );
			c.shadowColor = '#061e36';
			c.shadowBlur = 13;
			big( 'Clipmaps', 73, 521, 135 );
			label( 'BEN HOUSTON', 80, 571, 28, sun );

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

		if ( t > 8.2 ) {

			c.globalAlpha = smooth( ( t - 8.2 ) * 2 );
			box( 0, 0, 1280, 720, '#051328a6' );
			big( 'What would you put', 114, 310, 110 );
			big( 'in a clipmap?', 114, 426, 110, sun );
			label( brand, 118, 514, 30, ice );

		}

	} else {

		if ( id === 'snap' && t < 5.4 ) return;
		if ( id === 'pages' && t < 5.6 ) return;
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
		c.globalAlpha = after( cost ? 'over eight' : 'along each' );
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

	} else if ( id === 'cone' ) {

		path( [[ 100, 370 ], [ 1160, 134 ], [ 1160, 606 ]], '#28547c' );
		for ( let i = 0; i < 5; i ++ ) {

			const r = 14 * 1.85 ** i;
			const x = 100 + 5.2 * r;
			const color = palette[ i ];
			grid( x - r, 370 - r, r * 2, 2, color );
			dot( x, 370, 6, color );

		}

		dot( 100 + 1050 * ( t / 3 % 1 ), 370, 9, ink );
		label( 'Surface', 88, 475, 25, ice );
		label( 'Sample footprint', 790, 130, 25, sun );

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
			if ( i === 2 && t > cue( 'doorway' ) - 1 ) label( 'Door sealed', x, 576, 25, red );

		}

	}

}
