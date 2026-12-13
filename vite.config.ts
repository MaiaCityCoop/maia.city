import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

// GitHub Pages serves prod at /<repo> and next at /<repo>/next; local dev at /.
const base = (process.env.BASE_PATH ?? '') as '' | `/${string}`;

export default defineConfig({
	plugins: [
		sveltekit({
			compilerOptions: {
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			// Static SPA: the backend is the Neon Function, not this host.
			adapter: adapter({ fallback: '404.html' }),
			paths: { base },
			// I-72: an open tab finds a new release within a minute (default: an hour).
			version: {
				pollInterval: 60_000,
				...(process.env.MAIA_COMMIT ? { name: process.env.MAIA_COMMIT } : {})
			}
		})
	],
	server: { port: Number(process.env.PORT ?? 5173), strictPort: true }
});
