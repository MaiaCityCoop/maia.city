// I-315. Board, intent, gate, artifact and brain templates.
import { expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const VIEWS = [
	'IntentBoard',
	'StoriesView',
	'StoryPage',
	'IntentDetail',
	'TraceItem',
	'Journey',
	'Flows',
	'flow/Canvas',
	'flow/FlowNode',
	'flow/Inspector',
	'Inbox',
	'Dashboard',
	'GateLibrary',
	'GateRow',
	'GateView',
	'ArtifactAbout',
	'ArtifactChip',
	'ArtifactLibrary',
	'ArtifactView',
	'BrainDetail',
	'BrainGraph',
	'BrainScreens',
	'BrainView',
	'GameScreen',
	'Markdown',
	'SignRelease'
].map((f) => `src/lib/${f}.svelte`);

const config = () => Bun.JSONC.parse(readFileSync('biome.jsonc', 'utf8')) as Record<string, any>;

test('every view exists', () => {
	expect(VIEWS.filter((f) => !existsSync(f))).toEqual([]);
});

test('Svelte templates are formatted, .html and .svg are not', () => {
	const c = config();
	expect(c.html?.experimentalFullSupportEnabled).toBe(true);
	expect(c.html?.formatter?.enabled).toBe(false);
	const svelte = (c.overrides ?? []).find((o: any) => o.includes?.includes('**/*.svelte'));
	expect(svelte?.html?.formatter).toMatchObject({
		enabled: true,
		indentScriptAndStyle: true,
		selfCloseVoidElements: 'always',
		whitespaceSensitivity: 'css'
	});
});

test('biome ci passes on the views', () => {
	const bin = 'node_modules/.bin/biome';
	expect(existsSync(bin), 'Biome is not installed').toBe(true);
	const r = spawnSync(bin, ['ci', '--colors=off', ...VIEWS], { encoding: 'utf8' });
	expect(r.status, `${r.stdout}\n${r.stderr}`.slice(-4000)).toBe(0);
	expect(r.stdout + r.stderr).toContain(`Checked ${VIEWS.length} files`);
});
