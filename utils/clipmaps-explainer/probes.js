import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const { HOME, REF = HOME + '/Coding/.worktrees/radiance-explainer/utils/radiance-explainer', OUT = HOME + '/Coding/OpenSource/three.js-explainers/clipmaps' } = process.env;
const { openPage, readPixels } = await import( REF + '/tools/lib.js' );
const { page, close, adapter } = await openPage( 1920, 1080, { build: 'cascades' } );
console.log( adapter );

try {

	for ( const cells of [ undefined, 0, 1, 2, 3 ] ) {

		await page.evaluate( async state => {

			window.__explainer.apply( state );
			await window.__explainer.step( state.cells === undefined ? 90 : 4 );

		}, { position: [ - 8.5, 2.2, 0.3 ], target: [ 4, 3, - 0.6 ], hour: 10.5, exposure: 2.4, cells } );

		writeFileSync( OUT + '/probe' + ( cells ?? '' ) + '.png', execFileSync( 'ffmpeg', [
			'-v', 'error', '-f', 'rawvideo', '-pixel_format', 'rgba', '-video_size', '1920x1080', '-i', '-',
			'-frames:v', '1', '-vf', 'scale=1280:720', '-f', 'image2pipe', '-vcodec', 'png', '-'
		], { input: await readPixels( page ), maxBuffer: 10000000 } ) );

	}

} finally {

	await close();

}
