// Builds the Neon Function bundle we deploy (neon.ts uses bundler: "none"), so the smoke test
// loads exactly what ships. Unminified, so stack traces stay readable (esbuild marks each source
// file), and without a source map: an inline map was 3/4 of a 39 MB bundle, an 8 MB upload and a
// second of cold start on every deploy (I-153).
import { build } from 'esbuild';

const banner =
	"import{createRequire as ___cr}from'module';import{fileURLToPath as ___f}from'url';import{dirname as ___d}from'path';const require=___cr(import.meta.url);const __filename=___f(import.meta.url);const __dirname=___d(__filename);";

const out = 'dist/fn/index.mjs';
await build({
	entryPoints: ['api/fn.ts'],
	outfile: out,
	bundle: true,
	format: 'esm',
	platform: 'node',
	target: 'node24',
	external: ['pg-native'],
	banner: { js: banner },
	logLevel: 'error'
});
console.log(`built ${out}`);
