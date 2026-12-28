import { execFileSync } from 'node:child_process';
import { out } from './record.js';

// Use the actual first frame for platforms that allow a custom thumbnail too.
execFileSync( 'ffmpeg', [ '-y', '-v', 'error', '-i', out + '/clipmaps.mp4', '-frames:v', '1', '-q:v', '2', out + '/thumbnail.jpg' ] );
