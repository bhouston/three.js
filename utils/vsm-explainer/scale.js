// Show the same patch of pavement under two different shadow texel sizes.
// The sample positions are at cell centers. Bars run along x + y = constant.
export function scale( ctx, t ) {

	const ink = '#f4f1ea', gold = '#ffb84d', cyan = '#5ad1e6', red = '#ff6b5e';
	const side = 576, top = 240, left = 224, right = 1120;
	const pitch = 144, offset = 36, width = 22;
	const sample = ease( 0.12, 0.31 );
	const spread = ease( 0.38, 0.83 );
	const resolve = ease( 0.82, 0.94 );

	function ease( start, end ) {

		const p = Math.min( 1, Math.max( 0, ( t - start ) / ( end - start ) ) );
		return p * p * ( 3 - 2 * p );

	}

	function label( x, y, text, color, size = 34 ) {

		ctx.fillStyle = color;
		ctx.font = '700 ' + size + 'px Inter';
		ctx.fillText( text, x, y );

	}

	function bars() {

		ctx.beginPath();

		for ( let d = offset; d < 2 * side; d += pitch ) {

			ctx.moveTo( 0, d );
			ctx.lineTo( d, 0 );

		}

		ctx.strokeStyle = '#394657';
		ctx.lineWidth = width;
		ctx.stroke();

	}

	function panel( x, cell, blend ) {

		ctx.save();
		ctx.translate( x, top );
		ctx.beginPath();
		ctx.rect( 0, 0, side, side );
		ctx.clip();
		ctx.fillStyle = '#eeddb9';
		ctx.fillRect( 0, 0, side, side );
		bars();

		// Draw the resulting nearest-neighbor shadow behind the grid.
		ctx.globalAlpha = blend;
		ctx.fillStyle = '#eeddb9';
		ctx.fillRect( 0, 0, side, side );
		ctx.beginPath();

		const start = side / 2 - Math.ceil( side / ( 2 * cell ) ) * cell;

		for ( let i = start + cell / 2; i < side + cell / 2; i += cell ) {

			for ( let j = start + cell / 2; j < side + cell / 2; j += cell ) {

				const d = i + j - offset;
				const hit = Math.abs( d - pitch * Math.round( d / pitch ) ) < width / Math.SQRT2;

				if ( hit ) {

					ctx.globalAlpha = blend;
					ctx.fillStyle = '#394657';
					ctx.fillRect( i - cell / 2, j - cell / 2, cell, cell );

				}

				ctx.globalAlpha = x === left ? sample : 0;
				ctx.fillStyle = hit ? cyan : '#614620';
				ctx.beginPath();
				ctx.arc( i, j, cell * .05 + 1.8, 0, 2 * Math.PI );
				ctx.fill();

			}

		}

		ctx.globalAlpha = x === left ? sample * .5 : 0;
		ctx.strokeStyle = '#0d0f12';
		ctx.lineWidth = 1.5;
		ctx.beginPath();

		for ( let d = start; d <= side; d += cell ) {

			ctx.moveTo( d, 0 );
			ctx.lineTo( d, side );
			ctx.moveTo( 0, d );
			ctx.lineTo( side, d );

		}

		ctx.stroke();
		ctx.restore();

	}

	ctx.save();
	ctx.textAlign = 'center';
	ctx.textBaseline = 'alphabetic';
	label( left + side / 2, 212, 'Railing shadows', ink, 40 );
	label( right + side / 2, 212, 'Sampled shadows', ink, 40 );

	const cell = 18 + 54 * spread;
	panel( left, cell, 0 );
	panel( right, cell, 1 );

	ctx.globalAlpha = sample;
	ctx.strokeStyle = gold;
	ctx.lineWidth = 7;
	ctx.beginPath();
	ctx.moveTo( 862, 528 );
	ctx.lineTo( 1058, 528 );
	ctx.moveTo( 1028, 501 );
	ctx.lineTo( 1058, 528 );
	ctx.lineTo( 1028, 555 );
	ctx.stroke();
	label( 960, 396, 'One pixel', gold, 30 );
	ctx.strokeRect( 960 - cell / 2, 470 - cell / 2, cell, cell );
	label( 960, 606, ( cell / 18 ).toFixed( 1 ) + '× wide', gold, 30 );

	label( left + side / 2, 866, 'Each dot is a sample', ink );
	ctx.globalAlpha = sample * ( 1 - ease( .38, .45 ) );
	label( right + side / 2, 866, 'Samples land on the bars', cyan );
	ctx.globalAlpha = resolve;
	label( right + side / 2, 866, 'Samples miss every bar', red );
	ctx.restore();

}
