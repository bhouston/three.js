// Render both observer views from a frozen CSMHelper snapshot.
// This function runs inside the example page via Puppeteer.
export async function helperViews() {

	const { scene, renderer, csm, camera } = window.snapshot;
	const T = await import( 'three/webgpu' );
	const { CSMHelper } = await import( 'three/addons/csm/CSMHelper.js' );
	const helper = new CSMHelper( csm );
	helper.update();
	helper.updateMatrixWorld( true );
	const V = T.Vector3;
	const colors = [ '#5ad1e6', '#ffb84d', '#b388ff', '#7adc6c' ];
	const output = document.createElement( 'canvas' );
	output.width = 1920;
	output.height = 1080;
	const c = output.getContext( '2d' );
	function rect( x, y, w, h, color ) {

		c.fillStyle = color;
		c.fillRect( x, y, w, h );

	}

	function text( s, x, y, size, color = '#f4f1ea', align = 'left' ) {

		c.fillStyle = color;
		c.font = 'bold ' + size + 'px Helvetica';
		c.textAlign = align;
		c.fillText( s, x, y );

	}

	rect( 0, 0, 1920, 1080, '#0d0f12' );
	text( 'Four cascades, two viewpoints', 72, 85, 54 );
	text( 'three.js   /   CSMHelper', 1848, 80, 28, '#a5b1c0', 'right' );
	scene.fog = null;
	scene.backgroundNode = null;
	scene.background = new T.Color( 0x151e29 );
	renderer.setSize( 1600, 1600 );
	const planes = helper.cascadePlanes.map( p => [ - 0.5, 0.5 ].map( x => new V( x, 0, 0 ).applyMatrix4( p.matrixWorld ) ) );
	const boxes = helper.shadowLines.map( group => {

		const { min, max } = group.children[ 0 ].box;
		return [[ min.x, min.y ], [ max.x, min.y ], [ max.x, max.y ], [ min.x, max.y ]].map( ( [ x, y ] ) => new V( x, y, max.z ).applyMatrix4( group.matrixWorld ) );

	} );
	for ( let side = 0; side < 2; side ++ ) {

		const ox = 72 + side * 900, cx = ox + 438, cy = 545;
		const size = side ? 475 : 402;
		const view = new T.OrthographicCamera( - size / 2, size / 2, size / 2, - size / 2, 1, 1600 );
		if ( side ) {

			view.quaternion.copy( csm.lights[ 3 ].shadow.camera.quaternion );
			view.position.copy( boxes[ 3 ][ 0 ] ).lerp( boxes[ 3 ][ 2 ], 0.5 );
			view.translateZ( 600 );

		} else {

			view.position.set( 0, 600, - 12 );
			view.up.set( 0, 0, - 1 );
			view.lookAt( 0, 0, - 12 );

		}

		renderer.render( scene, view );
		c.drawImage( renderer.domElement, cx - 360, cy - 360, 720, 720 );
		rect( cx - 360, cy - 360, 720, 720, '#0d0f1255' );
		function project( p ) {

			const q = p.clone().project( view );
			return [ cx + q.x * 360, cy - q.y * 360 ];

		}

		function polygon( points, color ) {

			c.beginPath();
			for ( const p of points ) c.lineTo( ...project( p ) );
			c.closePath();
			c.fillStyle = color + '33';
			c.fill();
			c.strokeStyle = color;
			c.lineWidth = 4;
			c.stroke();

		}

		text( side ? 'From the sun' : 'From above', cx, 155, 34, '#ffffff', 'center' );
		for ( let i = 3; i >= 0; i -- ) {

			const near = planes[ i - 1 ] ?? [ camera.position, camera.position ];
			polygon( side ? boxes[ i ] : [ ...near, planes[ i ][ 1 ], planes[ i ][ 0 ] ], colors[ i ] );

		}

		if ( ! side ) {

			const [ x, y ] = project( camera.position );
			text( 'Camera', x, y + 40, 26, '#ffffff', 'center' );

		}

		text( side ? 'Shadow maps can overlap' : 'Camera slices meet at each split', cx, 948, 30, '#ffffff', 'center' );

	}

	const ends = [ camera.near, ...csm.breaks.map( x => x * csm.maxFar ) ];
	for ( let i = 0; i < 4; i ++ ) {

		const x = 110 + i * 445;
		rect( x, 995, 32, 32, colors[ i ] );
		text( 'C' + ( i + 1 ) + '    ' + ( i ? ends[ i ].toFixed( 1 ) : '0.05' ) + ' – ' + ends[ i + 1 ].toFixed( 1 ), x + 50, 1022, 29, colors[ i ] );

	}

	return output.toDataURL( 'image/png' ).split( ',' )[ 1 ];

}
