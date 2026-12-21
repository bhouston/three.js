// A cross-section through a directional shadow map. The light travels four units
// right for every three down. All depths start at a plane through the sun icon.
const sun = '#ffb84d', sky = '#5ad1e6', ink = '#f4f1ea', dim = '#9aa3ad', red = '#ff6b5e';
const ground = 790, roof = 385, wall = 465, right = 690;
const reach = ( ground - roof ) * 4 / 3;
const sample = 945;
const rays = Array.from( { length: 19 }, ( _, i ) => {

	const x = 345 + i * 50;
	const hit = x < wall || x > right + reach ? x : Math.max( wall, x - reach );
	const distance = 900 + ( x - sample ) * 0.8;
	return { x, hit, y: ground - ( x - hit ) * 0.75, depth: distance - ( x - hit ) * 1.25 };

} );

export function depth( ctx, t, stage ) {

	function ease( start, end ) {

		const p = Math.max( 0, Math.min( 1, ( t - start ) / ( end - start ) ) );
		return p * p * ( 3 - 2 * p );

	}

	function line( a, b, x, y, color, width = 3 ) {

		ctx.strokeStyle = color;
		ctx.lineWidth = width;
		ctx.beginPath();
		ctx.moveTo( a, b );
		ctx.lineTo( x, y );
		ctx.stroke();

	}

	function dot( x, y, r, color ) {

		ctx.fillStyle = color;
		ctx.beginPath();
		ctx.arc( x, y, r, 0, Math.PI * 2 );
		ctx.fill();

	}

	function label( x, y, value, color = ink, size = 32, weight = 600 ) {

		ctx.fillStyle = color;
		ctx.font = weight + ' ' + size + 'px Inter';
		ctx.fillText( value, x, y );

	}

	function box( x, y, w, h, color ) {

		ctx.fillStyle = color;
		ctx.fillRect( x, y, w, h );

	}

	ctx.save();
	ctx.textAlign = 'left';
	ctx.textBaseline = 'alphabetic';
	ctx.beginPath();
	ctx.rect( 96, 165, 1728, 719 );
	ctx.clip();

	const blocked = stage ? ease( 0.7, 0.84 ) : ease( 0.04, 0.29 );
	const point = stage ? ease( 0.58, 0.65 ) : ease( 0, 0.09 );
	const light = stage ? ease( 0.29, 0.39 ) : ease( 0.28, 0.48 );
	const shade = stage ? ease( 0.88, 0.94 ) : ease( 0.73, 0.84 );

	// The sidewalk, the sunlit facade and its windows.
	box( 115, ground, 1160, 26, '#353e49' );
	for ( let x = 150; x < 1275; x += 90 ) box( x, ground, 3, 26, '#171b20' );
	box( 115, ground - 6, 1160, 6, sun );
	box( right, ground - 6, reach, 6, '#566478' );
	box( wall, roof, right - wall, ground - roof, '#36404c' );
	box( wall, roof, 6, ground - roof, sun );
	box( wall, roof, right - wall, 6, sun );
	for ( let i = 0; i < 3; i ++ ) {

		for ( let j = 0; j < 5; j ++ ) {

			const x = 493 + i * 62, y = 414 + j * 76;
			box( x, y, 44, 52, '#19212a' );
			box( x, y, 44, 5, '#566374' );

		}

	}

	if ( stage ) {

		for ( const [ i, ray ] of rays.entries() ) {

			const start = 0.16 + i * 0.012;
			const p = ease( start, start + 0.09 );
			const length = Math.min( ray.depth, ( ray.hit - 115 ) / 0.8, ( ray.y - 175 ) / 0.6 );
			ctx.globalAlpha = ( 1 - 0.62 * point ) * p;
			line( ray.hit - length * 0.8, ray.y - length * 0.6, ray.hit - length * ( 1 - p ) * 0.8, ray.y - length * ( 1 - p ) * 0.6, '#b18343', 3 );
			dot( ray.hit, ray.y, 6 * p, sun );

		}

	}

	ctx.globalAlpha = 1;
	const halo = ctx.createRadialGradient( 225, 250, 26, 225, 250, 84 );
	halo.addColorStop( 0, '#ffb84d44' );
	halo.addColorStop( 1, '#ffb84d00' );
	dot( 225, 250, 84, halo );
	dot( 225, 250, 33, sun );
	for ( let i = 0; i < 12; i ++ ) {

		const a = i * Math.PI / 6;
		line( 225 + Math.cos( a ) * 45, 250 + Math.sin( a ) * 45, 225 + Math.cos( a ) * 59, 250 + Math.sin( a ) * 59, sun, 5 );

	}

	const hit = rays[ 12 ];
	ctx.setLineDash( [ 14, 11 ] );
	ctx.lineDashOffset = - t * 150;
	line( sample, ground, sample - 480 * blocked, ground - 360 * blocked, sky, 5 );
	ctx.setLineDash( [] );
	line( 225, 250, 225 + 240 * light, 250 + 180 * light, sun, 6 );
	dot( hit.hit, hit.y, 15 * light, '#0d0f12' );
	dot( hit.hit, hit.y, 10 * light, sun );
	dot( sample, ground, point * 25, '#5ad1e641' );
	dot( sample, ground, point * 12, sky );
	ctx.globalAlpha = point;
	label( 868, 862, 'Sidewalk', sky );
	ctx.globalAlpha = light;
	if ( stage ) box( 264, 409, 161, 55, '#0d0f12' );
	label( 278, 449, stage ? 'First hit' : 'Blocked', sun );
	ctx.globalAlpha = 1;

	if ( stage === 0 ) {

		ctx.globalAlpha = 1 - shade;
		label( 1110, 393, 'Can you see the sun?', ink, 52, 700 );
		ctx.globalAlpha = shade;
		label( 1110, 393, 'In shadow', red, 52, 700 );

	} else {

		ctx.globalAlpha = ease( 0, 0.07 );
		label( 1260, 246, 'View from the light', ink, 44, 700 );
		label( 1260, 306, 'One row of the shadow map', dim, 30 );
		for ( const [ i, ray ] of rays.entries() ) {

			const x = 1260 + i * 28;
			ctx.globalAlpha = ease( 0.07, 0.16 );
			box( x, 345, 26, 76, '#242931' );
			const v = Math.round( 255 - ray.depth * 0.19 );
			ctx.globalAlpha = ease( 0.25 + i * 0.012, 0.29 + i * 0.012 );
			box( x, 345, 26, 76, 'rgb(' + v + ',' + v + ',' + v + ')' );

		}

		ctx.globalAlpha = ease( 0.45, 0.52 );
		label( 1260, 467, 'Nearer is brighter', dim, 26 );
		ctx.globalAlpha = point;
		ctx.strokeStyle = sky;
		ctx.lineWidth = 5;
		ctx.strokeRect( 1595, 341, 28, 84 );
		label( 1260, 556, 'First hit', sun );
		box( 1260, 578, 510, 14, '#252c35' );
		box( 1260, 578, 170 * ease( 0.62, 0.71 ), 14, sun );
		ctx.globalAlpha = ease( 0.66, 0.72 );
		label( 1260, 671, 'Sidewalk', sky );
		box( 1260, 693, 510, 14, '#252c35' );
		box( 1260, 693, 510 * blocked, 14, sky );
		ctx.globalAlpha = shade;
		label( 1340, 803, 'In shadow', red, 46, 700 );

	}

	ctx.restore();

}
