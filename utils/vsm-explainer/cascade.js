// Plan view with the sun directly overhead. Each slice fits a square of its own.
export function cascade( ctx, t, stage ) {

	const ink = '#f4f1ea', dim = '#9aa3ad', warn = '#ff6b5e';
	const colors = [ '#5ad1e6', '#ffb84d', '#b388ff' ];
	const edges = [ 290, 570, 990, 1620 ];
	const y = 532, slope = 0.23;
	const height = x => ( x - 250 ) * slope;

	function fade( start, end ) {

		const u = Math.min( 1, Math.max( 0, ( t - start ) / ( end - start ) ) );
		return u * u * ( 3 - 2 * u );

	}

	function label( text, x, baseline, color, size ) {

		ctx.font = '700 ' + size + 'px Inter';
		ctx.fillStyle = color;
		ctx.fillText( text, x, baseline );

	}

	function slice( left, right ) {

		ctx.beginPath();
		ctx.moveTo( left, y - height( left ) );
		ctx.lineTo( right, y - height( right ) );
		ctx.lineTo( right, y + height( right ) );
		ctx.lineTo( left, y + height( left ) );
		ctx.closePath();

	}

	ctx.save();
	ctx.textAlign = 'center';
	ctx.textBaseline = 'alphabetic';
	ctx.lineJoin = 'round';

	const waste = stage ? fade( 0.11, 0.38 ) : 0;
	const reveal = stage ? 1 : fade( 0, 0.12 );

	label( 'Top view', 182, 220, dim, 32 );
	ctx.fillStyle = ink;
	ctx.beginPath();
	ctx.roundRect( 142, y - 29, 70, 58, 10 );
	ctx.fill();
	ctx.beginPath();
	ctx.moveTo( 217, y - 12 );
	ctx.lineTo( 244, y - 28 );
	ctx.lineTo( 244, y + 28 );
	ctx.lineTo( 217, y + 12 );
	ctx.fill();
	label( 'Camera', 192, y + 84, ink, 32 );

	slice( 250, 290 + 1330 * reveal );
	ctx.fillStyle = '#242c34';
	ctx.fill();

	for ( let i = 0; i < 3; i ++ ) {

		const x = edges[ i ], end = edges[ i + 1 ], side = end - x;
		const top = y - side / 2, center = x + side / 2;
		const color = colors[ i ];
		const split = stage ? 1 : fade( .08 + .035 * i, .16 + .035 * i );
		const map = stage ? 1 : fade( .22 + .045 * i, .31 + .045 * i );
		const focus = stage ? 0 : i === 0 ? fade( .42, .50 ) - fade( .68, .77 ) : i === 2 ? fade( .70, .82 ) - fade( .94, 1 ) : 0;

		ctx.globalAlpha = split;
		label( [ 'Near', 'Middle', 'Far' ][ i ], center, top - 14, color, 34 );

		ctx.globalAlpha = map;
		ctx.fillStyle = '#161a20';
		ctx.fillRect( x, top, side, side );

		// Hatch the area that the camera slice cannot use.
		ctx.save();
		ctx.beginPath();
		ctx.rect( x, top, side, side );
		ctx.clip();
		ctx.globalAlpha = .17 * waste;
		ctx.fillStyle = warn;
		ctx.fillRect( x, top, side, side );
		ctx.globalAlpha = .70 * waste;
		ctx.strokeStyle = warn;
		ctx.lineWidth = 3;
		ctx.beginPath();

		for ( let d = - side; d < side; d += 18 ) {

			ctx.moveTo( x + d, top + side );
			ctx.lineTo( x + d + side, top );

		}

		ctx.stroke();
		ctx.restore();

		slice( x, end );
		ctx.globalAlpha = split;
		ctx.fillStyle = '#202732';
		ctx.fill();
		ctx.globalAlpha = split * ( .22 + .20 * focus + .1 * waste );
		ctx.fillStyle = color;
		ctx.fill();
		ctx.globalAlpha = split;
		ctx.lineWidth = 4;
		ctx.strokeStyle = color;
		ctx.stroke();

		ctx.globalAlpha = map * ( .40 + .38 * focus - .21 * waste );
		ctx.lineWidth = 1.5;
		ctx.beginPath();

		for ( let j = 1; j < 16; j ++ ) {

			const offset = side * j / 16;
			ctx.moveTo( x + offset, top );
			ctx.lineTo( x + offset, top + side );
			ctx.moveTo( x, top + offset );
			ctx.lineTo( end, top + offset );

		}

		ctx.stroke();
		ctx.globalAlpha = map;
		ctx.lineWidth = 3;
		ctx.strokeRect( x, top, side, side );

		// Highlight the world footprint of a single sample.
		const cell = side / 16;
		ctx.globalAlpha = focus;
		ctx.fillStyle = ink;
		ctx.fillRect( center, y - cell, cell, cell );

	}

	ctx.globalAlpha = 1 - waste;
	ctx.globalAlpha *= stage ? 1 : fade( .30, .42 );
	label( 'Same sample count', 328, 796, ink, 36 );
	label( 'Different ground coverage', 376, 844, dim, 34 );
	ctx.globalAlpha = waste;
	ctx.fillStyle = warn;
	ctx.fillRect( 148, 766, 30, 30 );
	ctx.fillStyle = colors[ 0 ];
	ctx.fillRect( 148, 817, 10, 30 );
	ctx.fillStyle = colors[ 1 ];
	ctx.fillRect( 158, 817, 10, 30 );
	ctx.fillStyle = colors[ 2 ];
	ctx.fillRect( 168, 817, 10, 30 );
	ctx.textAlign = 'left';
	label( 'Outside the camera view', 195, 794, warn, 34 );
	label( 'Visible ground', 195, 845, ink, 34 );
	ctx.restore();

}
