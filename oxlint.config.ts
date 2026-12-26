import { defineConfig, type OxlintOverride } from 'oxlint';

/**
 * What each folder may import besides its own files. Another folder is always written from the top, without `src`, as in
 * `#backend/rules/category.ts`. A new package has to be added here too, so it is always a decision. A folder that isn't
 * here may import nothing.
 */
const ICONS = '#calls/shapes/icons.ts';
const ADDRESS = '#calls/shapes/address.ts';
const mayImport = {
  'src/calls': ['zod'],
  'src/backend/rules': [ICONS, '#types.json', '#schema/**', 'ajv/dist/2020.js', 'node:crypto', 'node:zlib'], // the last two only count, and open nothing
  'src/backend/answers': ['#backend/rules/**', 'node:*'],
  'src/backend/files': ['#package.json', ADDRESS, ICONS, '#backend/rules/**', 'node:*', 'zod'],
  'src/backend/cache': [ICONS, '#backend/files/**', '#backend/rules/**', 'node:*'],
  'src/backend/extensions': ['#backend/files/**', '#backend/rules/**', 'node:*', 'zod'],
  'src/backend/calls': [
    '#backend/cache/**',
    '#backend/extensions/**',
    '#backend/files/**',
    '#backend/rules/**',
    '#calls/**',
  ],
  'src/ways': [
    '#backend/calls/**',
    '#calls/**',
    '@trpc/server',
    '@trpc/server/adapters/ws',
    'node:*',
    'node:*/*',
    'ws',
    'zod',
  ],
  'src/page': [
    '#page/*',
    '@tailwindcss/vite',
    '@tanstack/react-query',
    '@vitejs/plugin-react',
    '#calls/shapes/*',
    'node:*',
    'react',
    'react-dom/client',
    'vite',
  ],
  'src/page/*': [], // a folder there that has no row of its own
  'src/page/data': [
    '#calls/**',
    '@tanstack/react-query',
    '@trpc/client',
    '@trpc/server',
    '@trpc/tanstack-react-query',
    'react',
    'zod',
  ],
  'src/page/pieces': ['#calls/shapes/*', 'marked', 'react'],
  'src/page/viewer': ['#calls/shapes/*', '#page/pieces/*', 'react', 'react-dom'], // it puts the buttons of a file into what is above it
  'src/page/views': [
    '#calls/shapes/*',
    '#page/data/*',
    '#page/pieces/*',
    '#page/viewer/*',
    '@tanstack/react-virtual',
    'react',
  ],
  'src/page/pages': [
    '#calls/shapes/*',
    '#page/data/*',
    '#page/pieces/*',
    '#page/viewer/*',
    '#page/views/*',
    '@tanstack/react-query',
    'react',
  ],
  // Lets the page's own tests ask glop itself
  'src/page/testing': ['#backend/**', '#calls/**', '#scripts/example.ts', '#ways/**', 'node:*'],
  // glop hands a type the bytes of its file, so it opens nothing. What draws it has only what every extension is promised.
  'extensions/*': ['#backend/files/type-code.ts', 'marked', 'zod'],
  'extensions/*/page': [
    '#page/for-extensions.ts',
    '@shikijs/*',
    '@shikijs/langs/*',
    'react',
    'three',
    'three/addons/**',
    'zod',
  ],
  // It shows all pieces and every name in the stylesheet
  'extensions/look-dev/page': ['#page/for-pieces.ts', '#page/style.css?raw', 'react'],
  'example/extensions/*/page': ['glop/page', 'react'],
  'src/app': [
    '#backend/calls/**',
    '#calls/app.ts',
    '#page/style.css?raw',
    '#scripts/home.ts',
    '#scripts/made.ts',
    '#ways/**',
    'electron',
    'node:*',
    'node:*/*',
    'zod',
  ],
  scripts: [
    '#.oxfmtrc.json',
    '#package.json',
    '#backend/**',
    '#calls/**',
    'ajv/dist/2020.js',
    '#page/sharing.ts',
    '#ways/**',
    'node:*',
    'oxfmt',
    'sharp',
    'vite',
    'vitest',
    'yaml',
  ],
};

/** What people run gets it from one file only. */
const PROGRAMS = { name: 'node:child_process', message: 'Take it from src/backend/files/starting.ts, which says why.' };

const only = (
  folder: string,
  allowed: string[],
  { isTest = false, startsPrograms = false } = {},
): NonNullable<OxlintOverride['rules']> => ({
  'no-restricted-imports': [
    'error',
    {
      paths: isTest || startsPrograms ? [] : [PROGRAMS],
      patterns: [
        {
          group: [
            '*',
            ...['./**', `#${folder.replace(/^src\//u, '')}/**`, ...allowed].map((one) => `!${one}`),
            '**/../**',
            ...(isTest ? [] : ['**/testing/**']),
          ],
          message: `${folder} may only import ${['its own files', ...allowed].join(', ')}. Only tests may import testing. See oxlint.config.ts.`,
        },
      ],
    },
  ],
});

/** The only classes with a number in them. Whether there is such a name is checked by itself. */
const NUMBERED = [
  '(?:[mp][xytrbl]?|gap(?:-[xy])?|space-[xy]|inset(?:-[xy])?|top|right|bottom|left|scroll-[mp][xytrbl]?)-[0-6]',
  '(?:min-|max-)?[wh]-(?:control-)?[0-6]',
  '(?:min-|max-)?[wh]-[1-5]/[2-5]',
  '(?:text|font|leading|shadow|icon)-[1-4]',
  'rounded(?:-[trbl]{1,2})?-[1-3]',
  'flex-1',
  'grid-cols-[1-5]',
].join('|');

/** Any other number, and a value in brackets, stands for something that has no name. */
const UNNAMED = {
  pattern: `^(?!(?:.*:)?-?(?:[a-z-]+|${NUMBERED})$)`,
  message: 'Use a name from style.css. Ask before adding one.',
};

/** How the page reaches glop and what it keeps in the browser. Only `src/page/data` does either. */
const OUTSIDE = ['fetch', 'WebSocket', 'EventSource', 'XMLHttpRequest', 'localStorage', 'sessionStorage', 'indexedDB'];

/** The page's own tests get their answers from glop itself. */
const inTests = (folder: string) =>
  folder.startsWith('src/page/')
    ? ['vitest', 'node:*', 'react-dom', 'react-dom/client', '#page/testing/*']
    : ['vitest'];

export default defineConfig({
  plugins: ['typescript', 'import', 'unicorn', 'oxc', 'vitest', 'promise', 'react', 'jsx-a11y'],
  categories: { correctness: 'error', suspicious: 'error', perf: 'error', pedantic: 'error' },
  jsPlugins: ['eslint-plugin-better-tailwindcss'],
  settings: { 'better-tailwindcss': { entryPoint: 'src/page/style.css' } },
  options: { typeAware: true, denyWarnings: true, reportUnusedDisableDirectives: 'error' },
  ignorePatterns: ['dashboard/', 'src/backend/rules/formats.ts'],
  rules: {
    ...only('A folder without a row', []),
    'import/no-cycle': 'error',
    // Also none of `import('…')` as a type, which the rule above doesn't see
    'typescript/consistent-type-imports': 'error',
    'typescript/no-explicit-any': 'error',
    'typescript/no-non-null-assertion': 'error',
    // These only have an opinion about how it looks, and following them makes it longer
    'no-inline-comments': 'off',
    'typescript/no-confusing-void-expression': ['error', { ignoreArrowShorthand: true }],
    'no-await-in-loop': 'off', // whoever writes one means one after another
    'typescript/prefer-readonly-parameter-types': 'off',
    // `String` makes text of a closed ID
    'typescript/no-base-to-string': ['error', { ignoredTypeNames: ['Closed', 'URLSearchParams'] }],
    'typescript/strict-void-return': 'off',
    // From before JSX needed no import
    'react/react-in-jsx-scope': 'off',
    'react/jsx-filename-extension': ['error', { extensions: ['.tsx'] }],
    // What draws a line or a heading is given to the piece that knows where it stands
    'react/no-unstable-nested-components': ['error', { allowAsProps: true }],
    'unicorn/no-array-callback-reference': 'off',
    // It takes a worker for a window, and only a window has an origin
    'unicorn/require-post-message-target-origin': 'off',
  },
  overrides: [
    { files: ['*.config.ts'], rules: { 'no-restricted-imports': 'off' } },
    ...Object.entries(mayImport).flatMap(([folder, allowed]) => [
      { files: [`${folder}/**`], rules: only(folder, allowed, { startsPrograms: folder === 'scripts' }) },
      { files: [`${folder}/**/*.test.*`], rules: only(folder, [...allowed, ...inTests(folder)], { isTest: true }) },
    ]),
    {
      files: ['src/page/**/*.tsx'], // an extension has a style of its own
      rules: {
        'better-tailwindcss/no-unknown-classes': 'error',
        'better-tailwindcss/no-conflicting-classes': 'error',
        // Sizes and colors have names in style.css, and nothing else is used
        'better-tailwindcss/no-restricted-classes': ['error', { restrict: [UNNAMED] }],
      },
    },
    {
      files: ['src/backend/files/starting.ts'],
      rules: only('src/backend/files', mayImport['src/backend/files'], { startsPrograms: true }),
    },
    // How far down or in a row is, how much of a bar is filled and where a spot is can't have a name
    {
      files: ['src/page/**/*.tsx', 'extensions/**/*.tsx'],
      excludeFiles: [
        'src/page/views/lines.tsx',
        'src/page/views/list-side.tsx',
        'src/page/pieces/progress.tsx',
        'src/page/pieces/row.tsx',
        'src/page/pieces/spots.tsx',
        'src/page/pieces/table.tsx',
        'src/page/pieces/time-bar.tsx',
        'src/page/viewer/file-place.tsx',
        'src/page/viewer/side-bar.tsx',
        'src/page/viewer/twin.tsx',
        'extensions/look-dev/page/styles.tsx',
        'extensions/look-dev/page/examples/edge.tsx',
        'extensions/text-files/page/{chunks,lines,table}.tsx',
      ],
      rules: { 'react/forbid-dom-props': ['error', { forbid: ['style'] }] },
    },
    {
      files: ['src/page/**', 'extensions/**'],
      excludeFiles: ['src/page/data/**', '**/*.test.*'],
      rules: { 'no-restricted-globals': ['error', ...OUTSIDE] },
    },
    // Their rows stand in boxes that measure them, which no `table` or `ul` can hold
    {
      files: [
        'src/page/pieces/table.tsx',
        'src/page/pieces/row.tsx',
        'src/page/views/list.tsx',
        'extensions/text-files/page/table.tsx',
      ],
      rules: { 'jsx-a11y/prefer-tag-over-role': 'off' },
    },
    // Nothing here reaches the computer without an import either
    {
      files: ['src/backend/rules/**'],
      rules: { 'no-restricted-globals': ['error', 'process', 'fetch', 'globalThis'] },
    },
    // Written by hand without types, as people write their own
    {
      files: ['example/extensions/**'],
      rules: Object.fromEntries(
        ['argument', 'assignment', 'call', 'member-access', 'return'].map((one) => [
          `typescript/no-unsafe-${one}`,
          'off',
        ]),
      ),
    },
    // They read our own schemas and answers, whose form is known
    {
      files: ['scripts/**', 'src/backend/answers/**', 'src/page/**/*.test.ts'],
      rules: { 'typescript/no-unsafe-type-assertion': 'off' },
    },
  ],
});
