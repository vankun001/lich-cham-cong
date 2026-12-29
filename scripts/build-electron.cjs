const esbuild = require('esbuild');
const path = require('node:path');

async function build() {
  const common = {
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node20',
    external: ['electron'],
    sourcemap: false,
    logLevel: 'info',
  };

  await esbuild.build({
    ...common,
    entryPoints: [path.resolve(__dirname, '../src/main/main.ts')],
    outfile: path.resolve(__dirname, '../dist-electron/main/main.js'),
  });

  await esbuild.build({
    ...common,
    entryPoints: [path.resolve(__dirname, '../src/main/preload.ts')],
    outfile: path.resolve(__dirname, '../dist-electron/main/preload.js'),
  });
}

build().catch((err) => {
  console.error(err);
  process.exit(1);
});
