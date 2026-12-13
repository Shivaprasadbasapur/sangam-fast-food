// Builds the React app (client/src) into public/app.bundle.js.
// npm run build   once
// npm run dev     rebuild on every save
import * as esbuild from 'esbuild';

const watch = process.argv.includes('--watch');
const options = {
  entryPoints: ['client/src/main.jsx'],
  outfile: 'public/app.bundle.js',
  bundle: true,
  minify: !watch,
  sourcemap: watch,
  jsx: 'automatic',
  charset: 'utf8',
  target: 'es2020',
  legalComments: 'eof',
  define: { 'process.env.NODE_ENV': watch ? '"development"' : '"production"' }
};

if (watch) {
  await (await esbuild.context(options)).watch();
  console.log('Watching client/src — refresh the browser after saving.');
} else {
  await esbuild.build(options);
  console.log('Built public/app.bundle.js');
}
