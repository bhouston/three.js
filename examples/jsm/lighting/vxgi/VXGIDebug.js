import { BufferAttribute, BufferGeometry, Color, DoubleSide, Group, Line2NodeMaterial, Mesh, MeshBasicNodeMaterial, MeshStandardNodeMaterial, Raycaster, Scene, SphereGeometry, StorageBufferAttribute, Vector2, Vector3, Vector4 } from 'three/webgpu';
import { Fn, If, Loop, Break, abs, attribute, bool, computeKernel, exp2, float, floor, getViewPosition, instanceIndex, int, ivec3, max, min, mix, normalView, pass, screenUV, select, sign, smoothstep, step, storage, texture3D, toneMappingExposure, uint, uniform, uniformArray, vec2, vec3, vec4 } from 'three/tsl';

import { LineSegments2 } from '../../lines/webgpu/LineSegments2.js';
import { LineSegmentsGeometry } from '../../lines/LineSegmentsGeometry.js';
import { createConeTracer, gather, clipmapLevel, clipmapUVW } from './VXGIConeTracer.js';

// The colors of the clipmap levels, from the finest one
export const LEVEL_COLORS = [ 0xff5d5d, 0xffa64d, 0xffe14d, 0x6fdc6f, 0x4db8ff, 0xb388ff ];

const MODES = { albedo: 0, direct: 1, radiance: 2, opacity: 3, plain: 4 };

// The boxes of voxels shown as voxelized, the frames they glow for and the records of the cone stream
const REGIONS = 24, GLOW_FRAMES = 20, STREAM = 2048;

const RING = 14, MAX_RINGS = 1600;

const _color = /*@__PURE__*/ new Color();
const _a = /*@__PURE__*/ new Vector3();
const _b = /*@__PURE__*/ new Vector3();
const _c = /*@__PURE__*/ new Vector3();

// The state of the views: each key becomes a property of the explainer contract
const DEFAULTS = {
	voxelMode: 'albedo', // what a voxel shows: albedo, direct, radiance, opacity or plain
	voxelLevel: - 1, // the level shown, or all of them nested
	voxelGain: 1, // scale of the direct and radiance modes
	levelTint: 0, // share of the color of its level in a voxel
	showLevels: false, // outlines of the levels: all of them, or those of a list
	showSlabs: false, // voxels glow when they are voxelized
	panel: - 1, // the level whose texture is shown beside the scene, seen from above
	clipCenter: null, // the point the clipmap follows instead of the camera
	cutY: null, // the height above which the voxels are cut away
	far: 500, // the far plane of the camera
	cones: null, // the cones of the picked point: pixel, bounce or glossy
	conePoint: null, // a position and a normal instead of the picked pixel
	coneFilter: null, // only the cones that escaped to the sky, or those that were blocked
	coneSpin: false, // rotate the cones per frame as the gather does
	roughness: 0.2, // of the glossy cone
	dim: 0, // darkens the picture below the overlays
	holdDirect: false, // the radiance stays at the direct light
	bounces: 'continuous', // or the number of bounces of a fixed solve
	directional: false, // directional radiance
	coneCount: null, // the cones of a pixel, instead of those of the page
	coneAngle: null, // their aperture in degrees
	ball: null, // the position of a moving ball
	dump: false // log the samples of the cones once
};

/**
 * The debug views of the VXGI explainer video. Nothing is built until a view asks for it.
 *
 * @param {Object} context - The objects of the example.
 * @return {Object} The controls of the views.
 */
export function createVXGIDebug( { renderer, scene, camera, model, giPass, refresh } ) {

	const volume = giPass.volume;
	const defaults = { coneCount: giPass.coneCount.value, coneAngle: giPass.coneAngle.value };
	const state = { ...DEFAULTS };

	let view = null, voxelKey = null, overlay = null, cones = null, ball = null, recording = false, frame = 0, accumulation = null, hadCenter = false;

	const regions = [];
	const regionA = Array.from( { length: REGIONS }, () => new Vector4() ), regionB = Array.from( { length: REGIONS }, () => new Vector4() );

	const uniforms = {
		mode: uniform( 0, 'int' ),
		level: uniform( - 1, 'int' ),
		gain: uniform( 1 ),
		tint: uniform( 0 ),
		dim: uniform( 0 ),
		panel: uniform( - 1, 'int' ),
		keep: uniform( 0 ),
		cameraWorld: uniform( camera.matrixWorld ),
		projectionInverse: uniform( camera.projectionMatrixInverse ),
		near: uniform( 0.1 ),
		pixelScale: uniform( 1 ),
		cutY: uniform( 1e6 ),
		aspect: uniform( 1 )
	};

	// the place of a pixel in the square that shows the texture of a level, in 0..1

	const panelLocal = () => {

		const height = float( 0.66 ), size = vec2( height.div( uniforms.aspect ), height );

		return screenUV.sub( vec2( float( 0.955 ).sub( size.x ), 0.15 ) ).div( size );

	};

	// voxels: a ray per pixel walks the voxels of the finest level at each place

	function createVoxelNode() {

		const resolution = volume.resolution, levels = volume.levelCount;
		const origins = uniformArray( volume._origins, 'vec3' );
		const palette = uniformArray( LEVEL_COLORS.map( ( hex ) => new Vector3().setFromColor( _color.set( hex ) ) ), 'vec3' );
		const boxes = uniformArray( regionA, 'vec4' ), glows = uniformArray( regionB, 'vec4' );
		const direct = texture3D( volume._directTexture );
		const triangleIds = storage( volume._triangleIdAttribute, 'uint' ).toReadOnly();
		const sizeOf = ( level ) => volume.voxelSizeNode.mul( exp2( float( level ) ) );
		const display = ( color ) => color.div( toneMappingExposure );

		// the color of a voxel and how much it glows

		const shade = ( cell, level ) => {

			const uvw = clipmapUVW( volume, cell.add( 0.5 ).mul( sizeOf( level ) ), float( level ) ).toConst();
			const color = vec3( 0.5 ).toVar();

			If( uniforms.mode.equal( MODES.albedo ), () => {

				const id = volume._merge( triangleIds, volume._address( ivec3( cell ), level ).index, max ).toConst();

				If( id.notEqual( uint( 0 ) ), () => {

					color.assign( volume._surface( id ).albedo );

				} );

			} ).ElseIf( uniforms.mode.equal( MODES.direct ), () => {

				const value = direct.sample( uvw ).level( 0 ).toConst();
				color.assign( value.rgb.div( max( value.a, 1e-4 ) ).mul( uniforms.gain ).mul( toneMappingExposure ) );

			} ).ElseIf( uniforms.mode.equal( MODES.radiance ), () => {

				const value = volume.radianceNode.sample( uvw ).level( 0 ).toConst();
				color.assign( value.rgb.div( max( value.a, 1e-4 ) ).mul( uniforms.gain ).mul( toneMappingExposure ) );

			} ).ElseIf( uniforms.mode.equal( MODES.opacity ), () => {

				color.assign( volume.opacityNode.sample( uvw ).level( 0 ).xyz );

			} );

			color.assign( mix( color, palette.element( level ), uniforms.tint ) );

			const glow = float( 0 ).toVar();

			for ( let i = 0; i < REGIONS; i ++ ) {

				const box = boxes.element( i ), local = cell.sub( box.xyz ), size = glows.element( i );
				const inside = int( box.w ).equal( level ).and( min( local.x, min( local.y, local.z ) ).greaterThanEqual( 0 ) ).and( local.x.lessThan( size.x ) ).and( local.y.lessThan( size.y ) ).and( local.z.lessThan( size.z ) );

				If( inside.and( abs( size.w ).greaterThan( abs( glow ) ) ), () => {

					glow.assign( size.w );

				} );

			}

			// amber for the static layer, cyan for the dynamic one

			color.assign( mix( color, select( glow.greaterThan( 0 ), vec3( 1, 0.62, 0.1 ), vec3( 0.2, 0.9, 1 ) ), abs( glow ).mul( 0.9 ) ) );

			return color;

		};

		const occupied = ( cell, level ) => volume.opacityNode.sample( clipmapUVW( volume, cell.add( 0.5 ).mul( sizeOf( level ) ), float( level ) ) ).level( 0 ).w.greaterThan( 0.01 );

		return Fn( () => {

			const viewDirection = getViewPosition( screenUV, float( 0.5 ), uniforms.projectionInverse ).normalize().toConst();
			const ro = uniforms.cameraWorld.mul( vec4( 0, 0, 0, 1 ) ).xyz.toConst();
			const rd = uniforms.cameraWorld.mul( vec4( viewDirection, 0 ) ).xyz.normalize().toConst();
			const rdSafe = select( abs( rd ).lessThan( vec3( 1e-6 ) ), vec3( 1e-6 ), rd ).toConst();

			// the rays start on the near plane, which cuts the scene open, and stay inside the box of the outermost level shown

			const outer = select( uniforms.level.greaterThanEqual( 0 ), uniforms.level, int( levels - 1 ) ).toConst();
			const boxMin = origins.element( outer ).mul( sizeOf( outer ) ).toConst();
			const t0 = boxMin.sub( ro ).div( rdSafe ).toConst(), t1 = boxMin.add( sizeOf( outer ).mul( resolution ) ).sub( ro ).div( rdSafe ).toConst();
			const tMin = min( t0, t1 ).toConst(), tMax = max( t0, t1 ).toConst();
			const tStart = uniforms.near.div( viewDirection.z.negate() ).toConst();
			const tEnd = min( tMax.x, min( tMax.y, tMax.z ) ).toConst();
			const tCut = select( ro.y.greaterThan( uniforms.cutY ).and( rd.y.lessThan( 0 ) ), uniforms.cutY.sub( ro.y ).div( rdSafe.y ), 0 );
			const t = max( max( tStart, tCut ), max( tMin.x, max( tMin.y, tMin.z ) ).add( 1e-3 ) ).toVar();

			const hit = bool( false ).toVar(), cut = bool( true ).toVar();
			const level = int( 0 ).toVar(), cell = vec3( 0 ).toVar(), normal = vec3( 0, 1, 0 ).toVar();

			Loop( { start: 0, end: 420, type: 'int', condition: '<', name: 's' }, () => {

				If( t.greaterThanEqual( tEnd ), () => {

					Break();

				} );

				const position = ro.add( rd.mul( t ) ).toConst();

				// the finest level whose box holds the position

				level.assign( outer );

				If( uniforms.level.lessThan( 0 ), () => {

					for ( let i = levels - 2; i >= 0; i -- ) {

						const local = position.div( sizeOf( i ) ).sub( origins.element( i ) );

						If( min( local.x, min( local.y, local.z ) ).greaterThanEqual( 0 ).and( max( local.x, max( local.y, local.z ) ).lessThan( resolution ) ), () => {

							level.assign( i );

						} );

					}

				} );

				const size = sizeOf( level ).toConst();
				cell.assign( floor( position.div( size ) ) );

				If( occupied( cell, level ), () => {

					hit.assign( true );
					Break();

				} );

				// on to the next voxel

				const tAxis = cell.add( step( vec3( 0 ), rd ) ).mul( size ).sub( ro ).div( rdSafe ).toConst();
				const tNext = min( tAxis.x, min( tAxis.y, tAxis.z ) ).toConst();

				normal.assign( vec3( select( tAxis.x.lessThanEqual( tNext ), 1, 0 ), select( tAxis.y.lessThanEqual( tNext ), 1, 0 ), select( tAxis.z.lessThanEqual( tNext ), 1, 0 ) ).mul( sign( rd ).negate() ) );
				cut.assign( false );
				t.assign( max( tNext, t ).add( size.mul( 1e-3 ) ) );

			} );

			const color = display( vec3( 0.012, 0.014, 0.018 ) ).toVar();

			If( hit, () => {

				const size = sizeOf( level ).toConst();
				const local = ro.add( rd.mul( t ) ).div( size ).sub( cell ).toConst();

				// the faces of a cube differ in brightness and its edges are dark, unless it is small on screen

				const face = abs( normal.y ).mul( 0.38 ).add( abs( normal.x ).mul( 0.14 ) ).add( 0.62 );
				const edge = min( local, local.oneMinus() ).add( abs( normal ) ).toConst();
				const pixels = size.mul( uniforms.pixelScale ).div( t ).toConst();
				const line = smoothstep( 0, float( 1.5 ).div( pixels ).min( 0.5 ), min( edge.x, min( edge.y, edge.z ) ) ).oneMinus().mul( pixels.sub( 3 ).div( 6 ).saturate() );

				color.assign( display( shade( cell, level ) ).mul( select( cut, float( 0.45 ), face ) ).mul( line.mul( 0.5 ).oneMinus() ) );

			} );

			// the texture of a level seen from above: a texel keeps its voxel while the level moves

			If( uniforms.panel.greaterThanEqual( 0 ), () => {

				const local = panelLocal().toConst();

				If( min( local.x, local.y ).greaterThan( - 0.008 ).and( max( local.x, local.y ).lessThan( 1.008 ) ), () => {

					color.assign( display( vec3( 0.9 ) ) );

				} );

				If( min( local.x, local.y ).greaterThanEqual( 0 ).and( max( local.x, local.y ).lessThan( 1 ) ), () => {

					const panelLevel = uniforms.panel, size = sizeOf( panelLevel ).toConst();
					const origin = origins.element( panelLevel ).toConst();
					const texel = floor( local.mul( resolution ) ).toConst();
					const wrap = ( value, start ) => start.add( value.sub( start ).mod( resolution ).add( resolution ).mod( resolution ) );
					const top = min( floor( min( ro.y.sub( uniforms.near ), uniforms.cutY ).div( size ) ).sub( 1 ), origin.y.add( resolution - 1 ) ).toConst();
					const column = vec3( wrap( texel.x, origin.x ), top, wrap( texel.y, origin.z ) ).toVar();
					const found = bool( false ).toVar();

					Loop( { start: 0, end: resolution, type: 'int', condition: '<', name: 'k' }, () => {

						If( column.y.lessThan( origin.y ), () => {

							Break();

						} );

						If( occupied( column, panelLevel ), () => {

							found.assign( true );
							Break();

						} );

						column.y.subAssign( 1 );

					} );

					color.assign( display( vec3( 0.03, 0.035, 0.045 ) ) );

					If( found, () => {

						color.assign( display( shade( column, panelLevel ) ).mul( top.sub( column.y ).div( resolution ).mul( 0.35 ).oneMinus() ) );

					} );

					// the seam is where the box of the level starts in the texture

					const seam = min( abs( local.x.mul( resolution ).sub( origin.x.mod( resolution ).add( resolution ).mod( resolution ) ) ), abs( local.y.mul( resolution ).sub( origin.z.mod( resolution ).add( resolution ).mod( resolution ) ) ) );

					color.assign( mix( color, display( vec3( 0.95 ) ), smoothstep( 0.22, 0.1, seam ) ) );

				} );

			} );

			return vec4( color, 1 );

		} )();

	}

	// overlays: a scene of its own drawn over the picture, so nothing of it is voxelized

	function getOverlay() {

		if ( overlay !== null ) return overlay;

		const overlayScene = new Scene();
		const levels = new Group();

		const edges = [];

		for ( let i = 0; i < 12; i ++ ) {

			const axis = i >> 2, u = ( axis + 1 ) % 3, v = ( axis + 2 ) % 3, a = [ 0, 0, 0 ], b = [ 0, 0, 0 ];

			a[ u ] = b[ u ] = i & 1;
			a[ v ] = b[ v ] = ( i >> 1 ) & 1;
			b[ axis ] = 1;
			edges.push( ...a, ...b );

		}

		const geometry = new LineSegmentsGeometry().setPositions( edges );

		for ( let i = 0; i < volume.levelCount; i ++ ) {

			const material = new Line2NodeMaterial( { color: LEVEL_COLORS[ i ], linewidth: 4, depthTest: false, transparent: true } );
			const box = new LineSegments2( geometry, material );

			box.frustumCulled = false;
			box.renderOrder = 10;
			levels.add( box );

		}

		levels.visible = false;
		overlayScene.add( levels );

		overlay = { scene: overlayScene, levels, node: pass( overlayScene, camera ) };

		return overlay;

	}

	// cones: the tracer logs the samples of the cones of one point, which are drawn as tubes

	function getCones() {

		if ( cones !== null ) return cones;

		const streamA = new StorageBufferAttribute( STREAM, 4 ), streamB = new StorageBufferAttribute( STREAM, 4 );
		const A = storage( streamA, 'vec4' ), B = storage( streamB, 'vec4' );

		const point = uniform( new Vector3() ), normal = uniform( new Vector3( 0, 1, 0 ) ), direction = uniform( new Vector3( 0, 1, 0 ) );
		const count = uniform( 1, 'uint' ), tanHalfAngle = uniform( 0.1 ), rotation = uniform( 0 ), elevation = uniform( 0.5 ), minLevel = uniform( 0 ), single = uniform( false, 'bool' );

		const build = () => computeKernel( Fn( () => {

			If( instanceIndex.equal( 0 ), () => {

				const cursor = uint( 1 ).toVar();

				const write = ( a, b ) => {

					If( cursor.lessThan( uint( STREAM ) ), () => {

						A.element( cursor ).assign( a );
						B.element( cursor ).assign( b );
						cursor.addAssign( 1 );

					} );

				};

				const trace = createConeTracer( volume, {
					radianceNode: volume.radianceNode,
					onStep: ( { position, lod, radiance, alpha } ) => write( vec4( position, lod ), vec4( radiance.rgb.div( max( radiance.a, 1e-4 ) ), alpha ) ),
					onEnd: ( { direction, escaped, color, alpha } ) => write( vec4( direction, select( escaped, - 2, - 1 ) ), vec4( color, alpha ) )
				} );

				// as the gather of a pixel and the bounce of a voxel place their cones

				const offset = volume.voxelSizeNode.mul( exp2( max( clipmapLevel( volume, point ).lod, minLevel ) ) ).mul( 1.5 );
				const origin = point.add( normal.mul( offset ) ).toConst();

				If( single, () => {

					trace( origin, direction, tanHalfAngle, volume.traceDistanceNode );

				} ).Else( () => {

					gather( trace, origin, normal, count, tanHalfAngle, volume.traceDistanceNode, rotation, elevation, null, minLevel );

				} );

				A.element( 0 ).assign( vec4( float( cursor ), origin ) );

			} );

		} )() ).setName( 'VXGI / Debug Cones' );

		// tubes

		const positions = new BufferAttribute( new Float32Array( MAX_RINGS * RING * 3 ), 3 ), normals = new BufferAttribute( new Float32Array( MAX_RINGS * RING * 3 ), 3 );
		const colors = new BufferAttribute( new Float32Array( MAX_RINGS * RING * 4 ), 4 ), rings = new BufferAttribute( new Float32Array( MAX_RINGS * RING ), 1 );

		const geometry = new BufferGeometry();
		geometry.setAttribute( 'position', positions );
		geometry.setAttribute( 'normal', normals );
		geometry.setAttribute( 'color', colors );
		geometry.setAttribute( 'ring', rings );

		// glassy tubes with a stripe per sample, so the steps show

		const material = new MeshBasicNodeMaterial( { transparent: true, depthWrite: false, depthTest: false, side: DoubleSide } );
		const tint = attribute( 'color', 'vec4' ), stripe = smoothstep( 0.55, 0.75, attribute( 'ring', 'float' ).fract().sub( 0.5 ).abs().mul( 2 ) );

		material.colorNode = tint.rgb.mul( stripe.mul( 0.5 ).add( 0.75 ) );
		material.opacityNode = tint.a.mul( normalView.z.abs().oneMinus().pow( 2 ).mul( 0.5 ).add( 0.1 ).add( stripe.mul( 0.4 ) ) );

		const tubes = new Mesh( geometry, material );
		tubes.frustumCulled = false;
		tubes.visible = false;

		const marker = new Mesh( new SphereGeometry( 0.06, 16, 8 ), new MeshBasicNodeMaterial( { color: 0xffffff, depthTest: false } ) );
		marker.renderOrder = 11;
		tubes.add( marker );

		getOverlay().scene.add( tubes );

		cones = { streamA, streamB, build, kernel: null, key: null, point, normal, direction, count, tanHalfAngle, rotation, elevation, minLevel, single, tubes, marker, positions, normals, colors, rings, pick: new Vector2( - 2, - 2 ), hit: false, data: [] };

		return cones;

	}

	// the world point below the picked pixel

	function pickPoint( pick ) {

		const target = getCones();

		if ( state.conePoint !== null ) {

			target.pick.set( - 2, - 2 );
			target.hit = true;
			target.point.value.fromArray( state.conePoint );
			target.normal.value.fromArray( state.conePoint, 3 );
			target.direction.value.copy( target.point.value ).sub( camera.position ).normalize().reflect( target.normal.value );

			return;

		}

		if ( target.pick.equals( pick ) ) return;

		target.pick.copy( pick );
		target.hit = false;

		if ( pick.x < 0 ) return;

		const size = renderer.getDrawingBufferSize( new Vector2() );
		const raycaster = new Raycaster();
		raycaster.setFromCamera( new Vector2( pick.x / size.x * 2 - 1, 1 - pick.y / size.y * 2 ), camera );

		const hit = raycaster.intersectObject( model, true )[ 0 ];

		if ( hit === undefined ) return;

		target.hit = true;
		target.point.value.copy( hit.point );
		target.normal.value.copy( hit.face.normal ).transformDirection( hit.object.matrixWorld );

		if ( target.normal.value.dot( raycaster.ray.direction ) > 0 ) target.normal.value.negate();

		target.direction.value.copy( raycaster.ray.direction ).reflect( target.normal.value );

	}

	const levelColor = ( lod, target ) => {

		const i = Math.min( Math.floor( lod ), LEVEL_COLORS.length - 1 ), j = Math.min( i + 1, LEVEL_COLORS.length - 1 );

		return target.set( LEVEL_COLORS[ i ] ).lerp( _color.set( LEVEL_COLORS[ j ] ), Math.min( lod - i, 1 ) );

	};

	// reads the stream of the last trace and rebuilds the tubes

	async function readCones() {

		const target = cones;
		const A = new Float32Array( await renderer.getArrayBufferAsync( target.streamA ) ), B = new Float32Array( await renderer.getArrayBufferAsync( target.streamB ) );
		const records = Math.min( A[ 0 ], STREAM ), origin = new Vector3( A[ 1 ], A[ 2 ], A[ 3 ] ), tan = target.tanHalfAngle.value;
		const positions = target.positions.array, normals = target.normals.array, colors = target.colors.array, ringIds = target.rings.array, color = new Color();
		const data = [], indices = [];

		let samples = [], ring = 0;

		for ( let i = 1; i < records; i ++ ) {

			const lod = A[ i * 4 + 3 ];

			if ( lod >= 0 ) {

				samples.push( { position: [ A[ i * 4 ], A[ i * 4 + 1 ], A[ i * 4 + 2 ] ], lod, radiance: [ B[ i * 4 ], B[ i * 4 + 1 ], B[ i * 4 + 2 ] ], alpha: B[ i * 4 + 3 ] } );
				continue;

			}

			// the end of a cone: its rings start at the apex and end at the last sample

			const cone = { direction: [ A[ i * 4 ], A[ i * 4 + 1 ], A[ i * 4 + 2 ] ], escaped: lod < - 1.5, color: [ B[ i * 4 ], B[ i * 4 + 1 ], B[ i * 4 + 2 ] ], alpha: B[ i * 4 + 3 ], samples };

			data.push( cone );
			samples = [];

			if ( state.coneFilter !== null && cone.escaped !== ( state.coneFilter === 'escaped' ) ) continue;

			_a.fromArray( cone.direction );
			_b.set( 0, 1, 0 );
			if ( Math.abs( _a.y ) > 0.9 ) _b.set( 1, 0, 0 );
			_b.cross( _a ).normalize();
			_c.crossVectors( _a, _b );

			const rings = [ { position: origin.toArray(), lod: cone.samples.length > 0 ? cone.samples[ 0 ].lod : 0, alpha: 0 }, ...cone.samples ];

			for ( let k = 0; k < rings.length && ring < MAX_RINGS; k ++, ring ++ ) {

				const { position, lod } = rings[ k ], before = k > 0 ? rings[ k - 1 ].alpha : 0;
				const distance = Math.hypot( position[ 0 ] - origin.x, position[ 1 ] - origin.y, position[ 2 ] - origin.z ), radius = distance * tan;

				// the cones fade with what is left of them, and with the distance once they are far out
				const alpha = Math.max( 1 - before, 0.06 ) * Math.min( Math.max( ( 60 - distance ) / 40, 0 ), 1 );

				levelColor( lod, color );

				for ( let j = 0; j < RING; j ++ ) {

					const angle = j / RING * Math.PI * 2, cos = Math.cos( angle ), sin = Math.sin( angle ), x = cos * radius, y = sin * radius, o = ( ring * RING + j );

					positions[ o * 3 ] = position[ 0 ] + _b.x * x + _c.x * y;
					positions[ o * 3 + 1 ] = position[ 1 ] + _b.y * x + _c.y * y;
					positions[ o * 3 + 2 ] = position[ 2 ] + _b.z * x + _c.z * y;

					normals[ o * 3 ] = _b.x * cos + _c.x * sin;
					normals[ o * 3 + 1 ] = _b.y * cos + _c.y * sin;
					normals[ o * 3 + 2 ] = _b.z * cos + _c.z * sin;

					ringIds[ o ] = k;

					colors[ o * 4 ] = color.r;
					colors[ o * 4 + 1 ] = color.g;
					colors[ o * 4 + 2 ] = color.b;
					colors[ o * 4 + 3 ] = alpha;

				}

				if ( k > 0 ) {

					for ( let j = 0; j < RING; j ++ ) {

						const a = ( ring - 1 ) * RING + j, b = ( ring - 1 ) * RING + ( j + 1 ) % RING;
						indices.push( a, b, a + RING, b, b + RING, a + RING );

					}

				}

			}

		}

		target.tubes.geometry.setIndex( indices );
		target.positions.needsUpdate = true;
		target.normals.needsUpdate = true;
		target.colors.needsUpdate = true;
		target.rings.needsUpdate = true;
		target.marker.position.copy( origin );
		target.data = data;

		if ( state.dump ) {

			state.dump = false;
			console.error( 'VXGI cones ' + JSON.stringify( { origin: origin.toArray(), tan, voxelSize: volume.voxelSize, cones: data } ) );

		}

	}

	// records the boxes the volume voxelizes

	function record() {

		if ( recording ) return;

		recording = true;

		const voxelize = volume._voxelize;

		volume._voxelize = function ( renderer, level, x, y, z, sx, sy, sz, staticLayer = true ) {

			// a whole level is the start of the volume and not a slab

			if ( sx * sy * sz < volume.resolution ** 3 ) regions.push( { level, box: [ x, y, z, sx, sy, sz ], frame, dynamic: ! staticLayer } );

			return voxelize.call( this, renderer, level, x, y, z, sx, sy, sz, staticLayer );

		};

	}

	const debug = {

		state,

		// The views of the explainer: the value of each is what `setView()` takes
		views: { voxels: 'voxels', 'gi-raw': 'gi-raw' },

		get view() {

			return view;

		},

		set view( value ) {

			view = value;

		},

		// Adds the state as properties to the explainer contract.
		attach( explainer ) {

			debug.explainer = explainer;

			for ( const key in DEFAULTS ) {

				Object.defineProperty( explainer, key, {
					get: () => state[ key ],
					set: ( value ) => {

						if ( JSON.stringify( state[ key ] ) === JSON.stringify( value ) ) return;

						state[ key ] = value;
						debug.apply( key );

					}
				} );

			}

		},

		// Applies a change of state that is not read per frame.
		apply( key ) {

			if ( key === 'bounces' ) {

				giPass.continuous = state.bounces === 'continuous';
				if ( state.bounces !== 'continuous' ) giPass.bounces = state.bounces;

			} else if ( key === 'coneCount' || key === 'coneAngle' ) {

				giPass[ key ].value = state[ key ] ?? defaults[ key ];

			} else if ( key === 'directional' ) {

				volume.directionalRadiance = state.directional;

			} else if ( key === 'holdDirect' ) {

				if ( state.holdDirect ) accumulation = volume.continuousAccumulationFactor.value;
				else volume.continuousAccumulationFactor.value = accumulation;

			} else if ( key === 'showSlabs' ) {

				record();

			} else if ( key === 'ball' && state.ball !== null && ball === null ) {

				ball = new Mesh( new SphereGeometry( 0.6, 32, 16 ), new MeshStandardNodeMaterial( { color: 0xff2a1a, roughness: 0.7 } ) );
				ball.castShadow = ball.receiveShadow = true;
				scene.add( ball );
				volume.setDynamic( ball );
				record();

			} else if ( key === 'showLevels' || key === 'cones' || key === 'dim' ) {

				// the overlays join the output when the first one is shown

				if ( overlay === null ) {

					getOverlay();
					refresh();

				}

			}

		},

		// Returns the output of the page with the view and the overlays on it.
		compose( base ) {

			let node = base;

			if ( view === 'gi-raw' ) {

				node = vec4( giPass.getGINode().sample( screenUV ).rgb.add( base.rgb.mul( uniforms.keep ) ), 1 );

			} else if ( view === 'voxels' ) {

				// the voxels replace the picture, which stays in the graph so the volume keeps updating

				voxelKey = volume._triangleAttribute;

				if ( voxelKey !== null ) node = vec4( createVoxelNode().rgb.add( base.rgb.mul( uniforms.keep ) ), 1 );

			}

			if ( overlay !== null ) {

				// nothing is drawn over the texture of a level

				const local = panelLocal(), outside = uniforms.panel.lessThan( 0 ).or( min( local.x, local.y ).lessThan( - 0.008 ) ).or( max( local.x, local.y ).greaterThan( 1.008 ) );
				const top = overlay.node.mul( select( outside, 1, 0 ) );

				node = vec4( node.rgb.mul( uniforms.dim.oneMinus() ).mul( top.a.oneMinus() ).add( top.rgb.div( toneMappingExposure ) ), 1 );

			}

			return node;

		},

		// Called before a frame is rendered.
		before() {

			frame ++;

			if ( state.clipCenter !== null ) {

				if ( volume.center === null || hadCenter === false ) volume.center = new Vector3();
				volume.center.fromArray( state.clipCenter );
				hadCenter = true;

			} else if ( hadCenter ) {

				volume.center = null;
				hadCenter = false;

			}

			if ( ball !== null ) {

				ball.visible = state.ball !== null;
				if ( state.ball !== null ) ball.position.fromArray( state.ball );

			}

			if ( state.holdDirect && volume._radianceIndex !== - 1 ) {

				volume.continuousAccumulationFactor.value = 0;
				volume.updateDirectLight( renderer, scene, true, false );

			}

			if ( camera.far !== state.far ) {

				camera.far = state.far;
				camera.updateProjectionMatrix();

			}

			uniforms.cutY.value = state.cutY === null ? 1e6 : state.cutY;
			uniforms.panel.value = state.panel;

			if ( view === 'voxels' ) {

				// the nodes of the voxels hold the buffers of the volume, which a new voxelization replaces

				if ( voxelKey !== volume._triangleAttribute && volume._triangleAttribute !== null && volume.needsUpdate === false ) refresh();

				uniforms.mode.value = MODES[ state.voxelMode ];
				uniforms.level.value = state.voxelLevel;
				uniforms.gain.value = state.voxelGain;
				uniforms.tint.value = state.levelTint;
				uniforms.near.value = camera.near;
				uniforms.pixelScale.value = renderer.getDrawingBufferSize( new Vector2() ).y / ( 2 * Math.tan( camera.fov * Math.PI / 360 ) );

			}

			uniforms.dim.value = state.dim;

			// the newest boxes glow and fade

			while ( regions.length > 0 && frame - regions[ 0 ].frame > GLOW_FRAMES ) regions.shift();

			for ( let i = 0; i < REGIONS; i ++ ) {

				const region = state.showSlabs ? regions[ regions.length - 1 - i ] : undefined;

				if ( region === undefined ) {

					regionB[ i ].set( 0, 0, 0, 0 );
					continue;

				}

				const glow = 1 - ( frame - region.frame ) / GLOW_FRAMES;

				regionA[ i ].set( region.box[ 0 ], region.box[ 1 ], region.box[ 2 ], region.level );
				regionB[ i ].set( region.box[ 3 ], region.box[ 4 ], region.box[ 5 ], region.dynamic ? - glow : glow );

			}

			const size = renderer.getDrawingBufferSize( new Vector2() );

			uniforms.aspect.value = size.x / size.y;

			if ( overlay !== null ) {

				overlay.levels.visible = state.showLevels !== false;

				for ( let i = 0; i < overlay.levels.children.length; i ++ ) {

					const box = overlay.levels.children[ i ], scale = volume.voxelSize * 2 ** i;

					box.visible = state.showLevels === true || ( Array.isArray( state.showLevels ) && state.showLevels.includes( i ) );
					box.position.copy( volume._origins[ i ] ).multiplyScalar( scale );
					box.scale.setScalar( scale * volume.resolution );
					box.material.linewidth = 4 * size.y / 1080;

				}

			}

		},

		// Called after a frame is rendered. Returns a promise when the frame has to wait.
		after() {

			if ( state.cones === null ) {

				if ( cones !== null ) cones.tubes.visible = false;
				return;

			}

			const target = getCones();

			pickPoint( debug.explainer.pick.value );

			target.tubes.visible = target.hit;

			if ( ! target.hit || volume._radianceIndex === - 1 ) return;

			// the tracer is built for one radiance representation

			if ( target.kernel === null || target.key !== volume.directionalRadiance ) {

				if ( target.kernel !== null ) target.kernel.dispose();
				target.kernel = target.build();
				target.key = volume.directionalRadiance;

			}

			const { x, y } = target.pick, shift = state.coneSpin ? ( frame % 64 ) * 5.588238 : 0;
			const noise = ( x, y ) => ( 52.9829189 * ( ( 0.06711056 * x + 0.00583715 * y ) % 1 ) ) % 1;

			target.single.value = state.cones === 'glossy';
			target.count.value = state.cones === 'bounce' ? volume.continuousTracesPerBounce.value : giPass.coneCount.value;
			target.tanHalfAngle.value = state.cones === 'glossy' ? Math.max( state.roughness ** 2, 0.03 ) : Math.tan( ( state.cones === 'bounce' ? volume.bounceConeAngle.value : giPass.coneAngle.value ) * Math.PI / 360 );
			target.rotation.value = state.coneSpin ? noise( x + shift, y + shift ) : 0;
			target.elevation.value = state.coneSpin ? noise( x + shift + 5.588238, y + shift + 3.14159 ) : 0.5;

			renderer.compute( target.kernel, 1 );

			return readCones();

		}

	};

	return debug;

}
