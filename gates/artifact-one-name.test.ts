// G (I-192) One name: artifact. Samuel, 2026-12-09: "globally rename resources to artifacts",
// "clean break". The code says artifact everywhere: no op, column, component, capability, prompt
// or text says resource, and no alias keeps the old op names. Two things keep the word on purpose:
// the OAuth standard's own names (RFC 8707 resource, RFC 9728 protected resource metadata), and
// the one view rename that lands old ?v=resources links on the Artifacts app. Old migrations are
// append-only and are not read here.
import { expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const KEPT = [
	/oauth-protected-resource/g,
	/resource_metadata/g,
	/resourceMetadata/g,
	/\bresources: MCP_RESOURCES/g,
	/MCP_RESOURCES/g,
	/\bresource: config\.mcpUrl/g,
	/clientRegistration(Default|Allowed)Resources/g,
	/OAuth-protected MCP resource/g,
	/resources: 'artifacts'/g
];
// I-460: one file reads the OAuth column (RFC 8707) on Better Auth's grants, by that exact name.
const KEPT_IN: Record<string, RegExp> = { 'api/agents.ts': /\bresources\b/g };
const isLeft = (file: string, line: string) =>
	/resource/i.test(
		[...KEPT, ...(KEPT_IN[file] ? [KEPT_IN[file]] : [])].reduce((l, re) => l.replace(re, ''), line)
	);

test('nothing in the code says resource, outside the OAuth standard and the view rename', () => {
	const files = spawnSync('git', ['ls-files', 'api', 'src', 'mods', 'scripts'], {
		encoding: 'utf8'
	})
		.stdout.split('\n')
		.filter((f) => /\.(ts|tsx|svelte|md|json)$/.test(f));
	expect(files.length).toBeGreaterThan(100);
	const left = files.flatMap((f) =>
		readFileSync(f, 'utf8')
			.split('\n')
			.flatMap((line, i) => (isLeft(f, line) ? [`${f}:${i + 1}: ${line.trim()}`] : []))
	);
	expect(left).toEqual([]);
});

test('the OAuth column is kept in one file, and only by its exact name', () => {
	const column = 'const named = grants.flatMap((g) => g.resources ?? []);';
	expect(isLeft('api/agents.ts', column)).toBe(false);
	expect(isLeft('api/auth.ts', column)).toBe(true);
	expect(isLeft('src/lib/ProfileAgents.svelte', column)).toBe(true);
	for (const line of ["'resource.list'", 'const resource = 1;', 'listResources()', 'resourcesOf()'])
		expect(isLeft('api/agents.ts', line), line).toBe(true);
});

test('no op keeps an old resource.* name', async () => {
	// The ops' surface as the code declares it (I-332).
	const { surface } = await import('../scripts/golden');
	const names = (await surface()).ops.map((o) => o.name);
	expect(names.filter((n) => n.startsWith('resource.'))).toEqual([]);
	expect(names.filter((n) => n.startsWith('artifact.')).length).toBeGreaterThan(5);
}, 30_000);
