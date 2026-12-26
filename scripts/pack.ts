/** Packs glop with Electron, as the app in a folder or as one file that installs it. So far only for Windows. */
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, type InlineConfig } from 'vite';
import about from '#package.json' with { type: 'json' };
import { buildAll } from './build-all.ts';
import { icon } from './icon.ts';
import { APP, madeFrom } from './made.ts';

const top = join(import.meta.dirname, '..');
const dist = join(top, 'dist');
const files = join(dist, 'app-files');
/** What the packing takes from here, and what lies beside those files in the app. */
const beside = join(dist, 'app-beside');
const icons = join(beside, 'icon.ico');

const part = (file: string, format: 'es' | 'cjs', name: string, from?: string): InlineConfig => ({
  configFile: false,
  root: join(top, 'src/app'),
  publicDir: false,
  ssr: { noExternal: true, external: ['electron'] },
  ...madeFrom(from),
  build: {
    ssr: file,
    target: 'node24',
    outDir: join(files, 'window'),
    emptyOutDir: false,
    rolldownOptions: { output: { format, entryFileNames: name, codeSplitting: false } },
  },
});

/** With the compiler that every Windows has. */
function compile(source: string, program: string): void {
  const compiler = join(process.env['SystemRoot'] ?? '', 'Microsoft.NET/Framework64/v4.0.30319/csc.exe');
  const words = ['-nologo', '-optimize', '-warnaserror', `-win32icon:${icons}`, `-out:${program}`];
  const { status, stdout } = spawnSync(compiler, [...words, join(top, 'src/app', source)], { encoding: 'utf8' });
  if (status !== 0) throw new Error(`Could not compile ${source}: ${stdout}`);
}

/** For electron-builder. */
const configFor = (output: string) => ({
  appId: APP,
  productName: 'glop',
  electronVersion: about.devDependencies.electron,
  directories: { output, buildResources: beside },
  electronLanguages: ['en-US'], // as all of glop is
  asar: false, // plain Node reads these files too
  npmRebuild: false, // it has no packages
  win: {
    icon: icons,
    extraFiles: [{ from: join(beside, 'glop.exe'), to: 'bin/glop.exe' }],
    extraResources: [{ from: join(beside, 'on-path.exe'), to: 'on-path.exe' }],
  },
  nsis: {
    artifactName: 'install-glop.exe',
    include: join(top, 'src/app/installer.nsh'),
    uninstallDisplayName: 'glop',
    installerLanguages: ['en_US'],
    packElevateHelper: false, // it never needs more rights
    differentialPackage: false, // nothing updates by itself
  },
});

/** Gives where it is. `from` is the commit, only for one that gets installed. */
export async function pack(as: 'app' | 'installer', from?: string): Promise<string> {
  if (process.platform !== 'win32') throw new Error('So far the app can only be made on Windows');
  for (const one of [files, beside]) rmSync(one, { recursive: true, force: true });
  await buildAll(from);
  await Promise.all([
    build(part('main.ts', 'es', 'main.mjs', from)),
    build(part('preload.ts', 'cjs', 'preload.cjs', from)),
  ]);
  for (const one of ['command', 'extensions', 'page', 'THIRD-PARTY-NOTICES.txt'])
    cpSync(join(dist, one), join(files, one), { recursive: true });
  writeFileSync(
    join(files, 'package.json'),
    JSON.stringify({
      name: 'glop',
      version: about.version,
      description: 'glop',
      author: 'glop', // or it says who made Electron
      main: 'window/main.mjs',
    }),
  );
  mkdirSync(beside);
  writeFileSync(icons, await icon());
  compile('command.cs', join(beside, 'glop.exe'));
  compile('on-path.cs', join(beside, 'on-path.exe'));
  const output = join(dist, as);
  rmSync(output, { recursive: true, force: true });
  const says = join(beside, 'config.json');
  writeFileSync(says, JSON.stringify(configFor(output)));
  const builder = fileURLToPath(import.meta.resolve('electron-builder/cli.js'));
  const target = as === 'app' ? 'dir' : 'nsis';
  const words = [builder, '--win', target, '--publish', 'never', '--projectDir', files, '--config', says];
  const { status } = spawnSync(process.execPath, words, { stdio: 'inherit' });
  if (status !== 0) throw new Error('electron-builder failed');
  for (const one of [files, beside]) rmSync(one, { recursive: true });
  return join(output, as === 'app' ? 'win-unpacked' : 'install-glop.exe');
}
