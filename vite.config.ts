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
		// The 3D city keeps everything of its own in one folder beside src.
		fs: { allow: ['munich'] }
	}
});
