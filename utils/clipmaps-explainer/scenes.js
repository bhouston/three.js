const navy = '#0c2d52', blue = '#173e69', ink = '#eef6ff', dim = '#9dc0e6';
const sun = '#ffd84d', ice = '#7fe7ff', violet = '#c9a4ff', green = '#8df0a0', red = '#ff8a7a';
const palette = [ sun, ice, violet, green, red ];
const clamp = x => Math.min( 1, Math.max( 0, x ) );
const smooth = x => clamp( x ) ** 2 * ( 3 - 2 * clamp( x ) );
const hash = n => Math.sin( 1657 * n ) * 43758.5 % 1;
const titles = [
	'Clipmaps Are Awesome', 'How much detail can you see?', 'A clipped mipmap', 'One uniform volume',
	'Five nested grids', 'Four bytes per cell', 'Snap to the world', 'Wrap the address', 'Update the leading edge',
	'Geometry clipmaps', 'Voxel cone tracing', 'A wider footprint', 'Signed distance', 'Virtual shadow maps',
	'The sun has a radius', 'Split radiance cascades', 'The thin wall problem', 'Clipmaps Are Awesome'
];

export function draw( c, images, { id, number, t, duration, cue, caption, brand } ) {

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

	function shot( key, text, zoom = 1, x = 640, y = 360 ) {

		c.drawImage( images[ key ], x * ( 1 - zoom ), y * ( 1 - zoom ), 1280 * zoom, 720 * zoom );
		box( 60, 520, 35 + text.length * 15, 52, '#071e39ec' );
		label( text, 77, 555, 24, sun );

	}

	function terrain( time, wire ) {

		const { sin, cos } = Math;
		const camera = time * 1.6;
		function point( x, z ) {

			const height = ( 1 - Math.exp( - x * x / 24 ) ) * ( 3 + 1.3 * sin( x * 0.6 + z * 0.3 ) + 0.7 * cos( z ) + 0.3 * sin( 2 * x + z ) );
			const scale = 665 / ( z - camera + 4 );
			return [ 640 + x * scale, 272 + ( 4 - height ) * scale ];

		}

		dot( 790, 210, 77, sun );
		for ( let level = 4; level >= 0; level -- ) {

			const step = 0.25 * 2 ** level;
			const origin = Math.floor( camera / step ) * step;
			const start = level ? Math.floor( camera / ( step / 2 ) ) * step / 2 + 8 * step : origin;
			for ( let z = origin + 16 * step; z > start; z -= step ) {

				for ( let i = - 36; i < 36; i ++ ) {

					const x = i * step, back = Math.max( start, z - step );
					const a = point( x, z ), b = point( x + step, z ), d = point( x, back ), e = point( x + step, back );
					const shade = 35 + 5 * level + 18 * Math.tanh( ( b[ 1 ] - a[ 1 ] ) / 15 );
					path( [ a, b, e, d, a ], 'hsl(193,52%,' + shade + '%)' );
					path( [ a, b, e, d, a, e ], wire ? palette[ level ] : '#0d39544d', wire ? 1.4 : 0.65 );

				}

			}

		}

	}

	function particles( time ) {

		// Cross section through a plane SDF. Integrate each impact analytically.
		for ( let i = 0; i < 6; i ++ ) box( 0, 535 - i * 47, 1280, 2, ice + '55' );
		box( 0, 538, 1280, 182, blue );
		for ( let i = 1; i <= 1250; i ++ ) {

			let age = time - Math.abs( hash( i ) ) * 7;
			if ( age < 0 ) continue;
			const speed = 740, radius = 2 + 3 * Math.abs( hash( i + 80 ) );
			const horizontal = hash( i + 35 ) * 140;
			const x = 630 + 95 * hash( i + 65 ) + horizontal * Math.min( age, 3.6 );
			let height = 490 - speed * age ** 2 / 2;
			age -= Math.sqrt( 980 / speed );
			let velocity = Math.sqrt( 980 * speed ) * 0.58;
			while ( age > 0 && velocity > 5 ) {

				const flight = 2 * velocity / speed;
				height = age < flight ? age * ( velocity - speed * age / 2 ) : 0;
				age -= flight;
				velocity *= 0.58;

			}

			dot( x, 537 - height - radius, radius, palette[ i % 4 ] );

		}

	}

	box( 0, 0, 1280, 720, navy );
	for ( let i = 0; i < 33; i ++ ) {

		box( i * 40, 0, 1, 720, blue );
		box( 0, i * 40, 1280, 1, blue );

	}

	if ( id === 'open' && t < cue( 'They can' ) ) {

		if ( t < cue( 'the light' ) ) terrain( t, false );
		else if ( t < cue( 'And what' ) ) shot( 'bounce', 'VXGI   /   SPONZA', 1 + t * 0.015 );
		else particles( t - cue( 'And what' ) + 1 );

	} else if ( id === 'end' && t < cue( 'So what' ) ) {

		for ( const [ i, key ] of [ 'bounce', 'soft', 'voxels', 'probe' ].entries() ) {

			const x = 130 + i % 2 * 512, y = 83 + Math.floor( i / 2 ) * 269;
			c.drawImage( images[ key ], x, y, 508, 265 );
			for ( let j = 2; j >= 0; j -- ) {

				const s = 216 / 2 ** ( 2 - j );
				c.globalAlpha = after( 'Change what' );
				grid( x + 254 - s / 2, y + 132 - s / 2, s, 1, palette[ j ], '#00000000' );

			}

			c.globalAlpha = 1;

		}

	} else if ( id === 'open' || id === 'end' ) {

		const start = id === 'open' ? cue( 'They can' ) : 0;
		for ( let i = 4; i >= 0; i -- ) {

			const size = 470 / 2 ** ( 4 - i ) * smooth( ( t - start - i * 0.22 ) * 2 );
			if ( size > 1 ) grid( 960 - size / 2, 355 - size / 2, size, 8, palette[ i ] );

		}

		box( 78, 216, 8, 235, sun );
		big( 'Clipmaps', 114, 320, 122 );
		big( 'Are Awesome', 114, 443, 115, sun );
		label( id === 'open' ? 'BEN HOUSTON   /   THREE.JS' : 'What would you put in it?', 110, 517, 28, ice );

	} else if ( id === 'map' || id === 'mip' ) {

		const zoom = id === 'map' ? 1 + 3 * smooth( progress * 2 ) - 3 * after( 'Out by', 3 ) : 1;
		for ( let i = 0; i < ( id === 'map' ? 1 : 3 ); i ++ ) {

			const size = id === 'map' ? 476 : 364;
			const x = 80 + 380 * i, y = 340 - size / 2;
			c.save();
			c.beginPath();
			c.rect( x, y, size, size );
			c.clip();
			box( x, y, size, size, '#27536e' );
			const cell = size * zoom / 24;
			for ( let u = - 12; u < 12; u ++ ) for ( let v = - 12; v < 12; v ++ ) {

				const col = Math.floor( u / 2 ** i ) * 17 + Math.floor( v / 2 ** i ) * 53;
				box( x + size / 2 + u * cell, y + size / 2 + v * cell, cell * 0.81, cell * 0.86, hash( col ) > 0.6 ? '#71ae91' : '#8eb4c8' );

			}

			for ( let j = 0; j < size; j ++ ) box( x + j, y + size / 2 + ( 48 * Math.sin( j / 73 ) - 70 ) * zoom, 2, 22 * zoom, '#197ab4' );
			c.restore();
			const side = size * ( 1 - ( 1 - 0.25 * 2 ** i ) * ( id === 'map' ? 1 : after( 'little window', 1.6 ) ) );
			c.strokeStyle = palette[ i ];
			c.lineWidth = 6;
			c.strokeRect( x + ( size - side ) / 2, y + ( size - side ) / 2, side, side );
			if ( id === 'mip' ) label( [ 'Fine', 'Half resolution', 'Quarter resolution' ][ i ], x, 573, 23, palette[ i ] );

		}

		if ( id === 'map' ) {

			big( 'One world', 640, 295, 92 );
			big( 'Many scales', 640, 397, 92, sun );
			label( 'Detail follows the viewer', 643, 471, 27, ice );

		} else label( '1998   /   Tanner, Migdal & Jones', 80, 127, 22, dim );

	} else if ( id === 'levels' || id === 'pages' ) {

		const pages = id === 'pages';
		const words = pages ? [ 'For sunlight', 'A fine', 'Coarser' ] : [ 'Now', 'Double', 'Then fifty', 'A hundred', 'And finally' ];
		for ( let i = words.length - 1; i >= 0; i -- ) {

			const s = 460 / 2 ** ( words.length - i - 1 );
			c.globalAlpha = after( words[ i ] );
			grid( 347 - s / 2, 350 - s / 2, s, 8, palette[ i ] );
			label( pages ? [ 'Near', 'Middle', 'Far' ][ i ] : 'L' + i + '    ' + ( 12.8 * 2 ** i ).toFixed( 1 ) + ' m', 692, 220 + i * 74, 38, palette[ i ] );
			if ( pages && t > cue( 'Split' ) ) {

				for ( let j = 0; j < 8; j ++ ) box( 347 + ( j - 4 ) * s / 8, 350 + ( Math.floor( j / 2 ) - 2 ) * s / 8, s / 8, s / 8, palette[ i ] + 'aa' );

			}

			c.globalAlpha = 1;

		}

		dot( 347, 350, 5, ink );
		label( pages ? 'Filled = requested pages' : '128³ cells per level', 692, 573, 27, dim );

	} else if ( id === 'dense' || id === 'cost' ) {

		const cost = id === 'cost';
		for ( let i = 15; i >= 0; i -- ) {

			const z = i * ( 6 + 4 * smooth( progress * 2 ) );
			grid( 88 + z, 280 - z * 0.85, 296, 12, cost ? ice : red, navy + '35' );

		}

		c.globalAlpha = cost ? 1 : after( 'That\'s two' );
		label( cost ? '5 × 128³ cells' : '2,048³ cells', 650, 223, 40, ink );
		c.globalAlpha = after( cost ? 'take just' : 'four bytes' );
		big( cost ? '41.9 MB' : '34.4 GB', 640, 390, 138, cost ? green : red );
		c.globalAlpha = after( cost ? 'That\'s about' : 'Cube that' );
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

		if ( ! snap ) label( 'x mod 8', 989, 488, 34, sun );

	} else if ( id === 'rate' ) {

		const step = t * 3;
		if ( t > cue( 'On average' ) ) label( '1 + ½ + ¼ + ⅛ + 1/16 = 1.9375 slabs per step', 180, 596, 25, ink );
		for ( let i = 0; i < 5; i ++ ) {

			const y = 142 + 90 * i;
			label( 'L' + i, 96, y + 38, 30, palette[ i ] );
			for ( let j = 0; j < 32; j ++ ) box( 180 + 25 * j, y, 22, 53, j === Math.floor( step / 2 ** i ) % 32 ? palette[ i ] : blue );
			label( '1 / ' + 2 ** i, 1030, y + 38, 29, palette[ i ] );

		}

	} else if ( id === 'terrain' ) {

		terrain( t, t > cue( 'Watch' ) );
		box( 60, 520, 554, 52, navy );
		label( '2004   /   Losasso & Hoppe   ·   Model', 76, 555, 22, sun );

	} else if ( id === 'gi' || id === 'sun' ) {

		const gi = id === 'gi';
		const cut = after( gi ? 'Now turn' : 'Lift', 1.6 );
		const scale = gi ? 1 + progress * 0.13 : 1.5 + progress * 0.5;
		shot( gi ? 'direct' : 'hard', gi ? 'DIRECT ONLY' : 'POINT SUN', scale, 525, 590 );
		c.save();
		c.beginPath();
		c.rect( 0, 0, cut * 1280, 720 );
		c.clip();
		shot( gi ? 'bounce' : 'soft', gi ? 'VXGI   /   BOUNCE + SKY' : 'SOFT SUN   /   0.014 rad', scale, 525, 590 );
		c.restore();
		if ( cut > 0 && cut < 1 ) box( cut * 1280, 0, 4, 720, sun );

	} else if ( id === 'cone' ) {

		if ( t > cue( 'Our VXGI' ) ) shot( 'voxels', 'VXGI   /   VOXEL GRID', 1 + progress * 0.08 );
		else {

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

		}

	} else if ( id === 'particles' ) {

		particles( t );
		label( 'Plane distance field   /   cross section', 65, 137, 23, ice );
		label( 'd = 0', 65, 583, 28, sun );
		if ( t > cue( 'direction' ) ) {

			path( [[ 230, 530 ], [ 230, 337 ]], green, 5 );
			path( [[ 212, 347 ], [ 248, 347 ], [ 230, 315 ]], green );
			label( 'Normal', 110, 285, 27, green );

		}

	} else if ( id === 'split' ) {

		const n = t < cue( 'Each coloured' ) || t > cue( 'The rays' ) ? - 1 : Math.floor( 4 * ( t - cue( 'Each coloured' ) ) / ( cue( 'The rays' ) - cue( 'Each coloured' ) ) );
		shot( n < 0 ? 'probe' : 'probe' + n, n < 0 ? 'SPLIT RADIANCE CASCADES' : 'PROBE SPACING   /   ' + 2 ** n + '×', 1.2 - 0.2 * progress );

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

	box( 0, 0, 1280, 78, '#071f3bf5' );
	label( String( number + 1 ).padStart( 2, '0' ) + ' / 18', 58, 50, 24, sun );
	big( titles[ number ], 218, 56, 42 );
	label( brand, 1216, 49, 22, dim, 'right' );
	box( 0, 621, 1280, 99, '#061d38fa' );
	label( caption, 640, 677, 30, ink, 'center', 'Arial' );
	box( 0, 714, 1280 * ( number + progress ) / 18, 6, sun );

}
