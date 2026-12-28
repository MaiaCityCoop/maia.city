import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig, type Plugin } from 'vite';
import { leanShaders } from './munich/page/lean.ts';

// GitHub Pages serves prod at /<repo> and next at /<repo>/next; local dev at /.
const base = (process.env.BASE_PATH ?? '') as '' | `/${string}`;

/** Shaders of the 3D city are texts no packer looks into: their comments stay at home. */
const lean: Plugin = {
	name: 'lean-shaders',
	apply: 'build',
	enforce: 'pre',
	transform(code, id) {
		if (!/\/munich\/engine\/[^?]*\.ts/.test(id)) return;
		const less = leanShaders(code);
		return less === code ? undefined : { code: less, map: null };
	}
};

export default defineConfig({
	plugins: [
		lean,
		sveltekit({
			compilerOptions: {
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			// Static SPA: the backend is the Neon Function, not this host.
			adapter: adapter({ fallback: '404.html' }),
			paths: { base },
			// An open tab finds a new release within a minute (default: an hour).
			version: {
				pollInterval: 60_000,
				...(process.env.MAIA_COMMIT ? { name: process.env.MAIA_COMMIT } : {})
			}
		})
	],
	server: {
		port: Number(process.env.PORT ?? 5173),
		strictPort: true,
		// The 3D city and the engine keep everything of their own in folders beside src.
		fs: { allow: ['munich', 'engine'] }
	}
});
