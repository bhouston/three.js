const ink = '#f4f1ea', gold = '#ffb84d', cyan = '#5ad1e6', panel = '#161a20';

export function ease( t ) {

	t = Math.max( 0, Math.min( 1, t ) );
	return t * t * ( 3 - 2 * t );

}

export function label( c, text, x, y, size = 34, color = ink, align = 'left', weight = 700 ) {

	c.font = weight + ' ' + size + 'px Inter';
	c.textAlign = align;
	c.fillStyle = color;
	c.fillText( text, x, y );

}

export function diagram( c, id, t, cue ) {

	function rect( x, y, w, h, color ) {

		c.fillStyle = color;
		c.fillRect( x, y, w, h );

	}

	function grid( x, y, n, cell, color ) {

		for ( let i = 0; i <= n; i ++ ) {

			rect( x, y + i * cell, n * cell, 2, color );
			rect( x + i * cell, y, 2, n * cell, color );

		}

	}

	function arrow( x, y, end, bottom, p ) {

		if ( p <= 0 ) return;
		c.save();
		c.translate( x, y );
		c.rotate( Math.atan2( bottom - y, end - x ) );
		const d = Math.hypot( bottom - y, end - x ) * p;
		rect( 0, - 3, d, 6, gold );
		c.beginPath();
		c.moveTo( d + 12, 0 );
		c.lineTo( d - 10, 13 );
		c.lineTo( d - 10, - 13 );
		c.fill();
		c.restore();

	}

	// A stylized street plan. Keep the same block highlighted through the lookup.
	function streets( x, y, zoom ) {

		c.save();
		c.beginPath();
		c.rect( x, y, 560, 560 );
		c.clip();
		rect( x, y, 560, 560, '#394352' );
		c.translate( x + 315, y + 245 );
		c.scale( zoom, zoom );
		c.translate( - 315, - 245 );
		for ( let i = 0; i < 4; i ++ ) {

			for ( let j = 0; j < 4; j ++ ) {

				const a = 140 * i + 16, b = 140 * j + 16;
				rect( a, b, 108, 108, '#202831' );
				rect( a + 9, b + 9, 45, 90, '#52647a' );
				rect( a + 62, b + 9, 37, 49, '#72869c' );
				rect( a + 62, b + 66, 37, 33, '#396c5e' );

			}

		}

		rect( 280, 210, 70, 70, '#ffb84d66' );
		c.strokeStyle = gold;
		c.lineWidth = 3;
		c.strokeRect( 280, 210, 70, 70 );
		c.restore();

	}

	if ( id === 'history' ) {

		const list = [
			[ '2001', 'Cornell University', 'Adaptive Shadow Maps', 'Cornell' ],
			[ '2007', 'TU Wien', 'Fitted Virtual Shadow Maps', '2007' ],
			[ 'UE5', 'Epic Games', 'Virtual Shadow Maps', 'Epic' ]
		];
		label( c, 'Where did the idea come from?', 96, 235, 56 );
		for ( let i = 0; i < 3; i ++ ) {

			const [ date, who, what, trigger ] = list[ i ], y = 302 + i * 186;
			const a = cue( trigger, 0.7 );
			c.globalAlpha = 0.18 + 0.82 * a;
			rect( 96, y, 1728, 154, panel );
			rect( 96, y, 8, 154, gold );
			label( c, date, 145, y + 95, 54, gold );
			label( c, who, 375, y + 94, 44 );
			label( c, what, 975, y + 92, 41, cyan );

		}

		c.globalAlpha = 1;
		return;

	}

	if ( id === 'tiles' ) {

		label( c, 'A street map', 164, 222, 44 );
		streets( 164, 270, 1 + 2.2 * Math.sin( Math.PI * ease( ( t - 0.07 ) * 2.3 ) ) );
		c.globalAlpha = cue( 'detailed' );
		grid( 164, 270, 8, 70, '#ffffff66' );
		c.globalAlpha = cue( 'virtual' );
		arrow( 790, 550, 1040, 550, cue( 'virtual' ) );
		label( c, 'One virtual level', 1120, 222, 44, cyan );
		rect( 1120, 270, 560, 560, panel );
		grid( 1120, 270, 128, 560 / 128, '#32404b' );
		const p = cue( 'split' );
		rect( 1400, 480, 4.375, 4.375, gold );
		c.globalAlpha = cue( '16,384' );
		label( c, '16,384 × 16,384 pixels', 1400, 881, 32, cyan, 'center' );
		c.globalAlpha = p;
		rect( 1120, 270, 560, 560, panel );
		grid( 1120, 270, 8, 70, '#546675' );
		rect( 1400, 480, 70, 70, gold );
		c.globalAlpha = cue( 'pages' );
		label( c, '8 × 8 page detail', 1400, 365, 32, ink, 'center' );
		label( c, '1 page', 1400, 667, 36, gold, 'center' );
		label( c, '128 × 128 pixels', 1400, 724, 34, ink, 'center' );
		return;

	}

	const pool = id === 'pool';
	const visible = pool ? 1 : cue( 'surfaces' ), point = pool ? 1 : cue( 'pavement' );
	const request = pool ? 1 : cue( 'sun’s' );
	label( c, pool ? 'Virtual map' : 'Street from above', 112, 220, 42 );
	if ( ! pool ) {

		streets( 112, 270, 1 );
		c.globalAlpha = visible;
		c.fillStyle = '#5ad1e655';
		c.strokeStyle = cyan;
		c.lineWidth = 4;
		c.beginPath();
		c.moveTo( 399, 792 );
		c.lineTo( 290, 405 );
		c.lineTo( 565, 405 );
		c.closePath();
		c.fill();
		c.stroke();
		label( c, 'Camera view', 392, 880, 32, cyan, 'center' );
		c.globalAlpha = point;
		c.fillStyle = gold;
		c.beginPath();
		c.arc( 400, 535, 11, 0, Math.PI * 2 );
		c.fill();
		arrow( 700, 518, 1110, 518, request );
		c.globalAlpha = request;
		label( c, 'Sun’s map', 1152, 220, 42, cyan );

	}

	const left = pool ? 112 : 1152;
	rect( left, 270, 560, 560, panel );
	grid( left, 270, 8, 70, '#475263' );
	rect( left + 280, 480, 70, 70, gold );
	label( c, 'Requested page', left + 280, 880, 32, gold, 'center' );
	if ( ! pool ) {

		const a = cue( 'building' );
		c.globalAlpha = a;
		rect( 199, 436, 47, 81, ink );
		arrow( 252, 471, 385, 530, a );
		return;

	}

	const slot = cue( 'slot' ), table = cue( 'directory' );
	c.globalAlpha = slot;
	label( c, 'Physical pool', 1256, 220, 42, cyan );
	rect( 1256, 270, 560, 560, panel );
	for ( const i of [ 0, 1, 2, 3, 4, 6, 7, 8 ] ) rect( 1256 + i % 4 * 140, 270 + Math.floor( i / 4 ) * 140, 140, 140, '#254551' );
	grid( 1256, 270, 4, 140, '#627385' );
	rect( 1396, 410, 140, 140, gold );
	label( c, '6', 1466, 499, 54, panel, 'center' );
	label( c, 'Slot 6', 1536, 880, 32, gold, 'center' );
	c.globalAlpha = table;
	label( c, 'Page table', 968, 411, 38, ink, 'center' );
	rect( 796, 451, 344, 105, '#323942' );
	label( c, 'E4    →    6', 968, 518, 42, gold, 'center' );
	label( c, 'E4', 427, 526, 30, panel, 'center' );
	arrow( 474, 515, 770, 515, table );
	arrow( 1150, 510, 1374, 484, cue( 'find' ) );
	c.globalAlpha = cue( 'distance' );
	label( c, 'Read depth', 968, 684, 36, cyan, 'center' );
	label( c, 'Compare distances', 968, 742, 34, ink, 'center' );

}
