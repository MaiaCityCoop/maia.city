import { defineConfig } from '@playwright/test';

/**
 * Two environments, both on throwaway PGlite databases:
 *  - "live" stand-in: account system API :8788 + app :5174 (passkeys)
 *  - "localhost": environment API :8787 + app :5173, signing in via the hand-off
 */
const api = (port: number, env: Record<string, string>) => ({
	command: 'bun --no-env-file api/dev.ts',
	url: `http://localhost:${port}/health`,
	reuseExistingServer: false,
	env: {
		PORT: String(port),
		MAIA_DB_DIR: 'memory://',
		MAIA_FILES_DIR: `/tmp/maia-e2e-files-${port}`,
		...env
	}
});
// Static builds (bun run build:e2e): Vite mode files .env.e2e-* set the public env.
const app = (port: number, dir: string) => ({
	command: `bun e2e/serve.ts ${dir} ${port}`,
	url: `http://localhost:${port}`,
	reuseExistingServer: false
});

export default defineConfig({
	testDir: 'e2e',
	timeout: 120_000,
	workers: 1,
	// A failed run keeps its evidence (CI uploads test-results/ on failure).
	use: { trace: 'retain-on-failure', screenshot: 'only-on-failure' },
	webServer: [
		api(8788, {
			AUTH_MODE: 'provider',
			APP_ORIGIN: 'http://localhost:5174',
			RP_ID: 'localhost',
			BETTER_AUTH_SECRET: 'end-to-end-only-secret-made-up-for-the-local-run-never-used-elsewhere'
		}),
		api(8787, { AUTH_URL: 'http://localhost:8788' }),
		app(5174, '.e2e/live'),
		app(5173, '.e2e/local')
	]
});
