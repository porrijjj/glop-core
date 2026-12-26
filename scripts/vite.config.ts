/** Makes one file of the `glop` command, with its guides beside it, since agents open those themselves. */
import { defineConfig } from 'vite';
import { madeFrom } from './made.ts';

export default defineConfig({
  ...madeFrom(),
  root: import.meta.dirname,
  publicDir: '../guides',
  ssr: { noExternal: true }, // nobody has our packages
  build: {
    ssr: 'built.ts',
    target: 'node24',
    outDir: '../dist/command',
    emptyOutDir: true,
    // By this name Node knows what it is, wherever it lies
    rolldownOptions: { output: { entryFileNames: 'glop.mjs', codeSplitting: false } },
  },
});
