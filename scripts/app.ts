/**
 * Makes the app: a folder in `dist/app` with a program that somebody starts like any other. It brings its own
 * Node, so nothing has to be installed. The first time it downloads Electron.
 *
 *     npm run app
 */
import { pack } from './pack.ts';

console.log(await pack('app'));
