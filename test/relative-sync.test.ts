import { expect, test } from 'bun:test';
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { join, relative } from 'node:path';
import { tmpdir } from 'node:os';
import { syncWorkspace } from '../scripts/gate-sandbox';

test('workspace sync resolves the CLI once when Actions passes a relative checkout path', () => {
	const root = mkdtempSync(join(tmpdir(), 'sync-workspace-'));
	try {
		const ws = join(root, 'ws');
		const kit = join(ws, 'node_modules/@sveltejs/kit');
		mkdirSync(kit, { recursive: true });
		writeFileSync(
			join(kit, 'svelte-kit.js'),
			"if (Bun.argv[2] === 'sync') await Bun.write('ran', 'ok')"
		);
		syncWorkspace(relative(process.cwd(), ws));
		expect(existsSync(join(ws, 'ran'))).toBe(true);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});
