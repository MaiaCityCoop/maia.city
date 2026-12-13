import { expect, test } from 'bun:test';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join, relative } from 'node:path';
import { tmpdir } from 'node:os';
import { syncWorkspace } from '../scripts/gate-sandbox';

const routes = "await Bun.write('.svelte-kit/types/route_meta_data.json', '{}')";
const config = "await Bun.write('node_modules/$app/tsconfig.json', '{}')";
const complete = `if (Bun.argv[2] === 'sync') { ${routes}; ${config}; }`;

function sync(script?: string) {
	const root = mkdtempSync(join(tmpdir(), 'sync-workspace-'));
	try {
		const ws = join(root, 'ws');
		const kit = join(ws, 'node_modules/@sveltejs/kit');
		mkdirSync(kit, { recursive: true });
		if (script) writeFileSync(join(kit, 'svelte-kit.js'), script);
		syncWorkspace(relative(process.cwd(), ws));
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
}

test('sync resolves the CLI once when Actions passes a relative checkout path', () => {
	expect(() => sync(complete)).not.toThrow();
});

test('missing CLI, nonzero exit and partial generated inputs abort measurement', () => {
	expect(() => sync()).toThrow('Missing svelte-kit CLI');
	expect(() => sync(`${complete}process.exit(1)`)).toThrow('svelte-kit sync failed');
	expect(() => sync(routes)).toThrow('Missing sync output node_modules/$app/tsconfig.json');
	expect(() => sync(config)).toThrow('Missing sync output .svelte-kit/types/route_meta_data.json');
});
