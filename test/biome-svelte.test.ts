// The Svelte half of the house style. gates/biome.test.ts checks every file against it.
import { expect, test } from 'bun:test';
import { tracked } from '../gates/arch/lib';

test('Svelte templates are formatted as one style, .html and .svg are not', async () => {
	const c = Bun.JSONC.parse(await Bun.file('biome.jsonc').text()) as Record<string, any>;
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

test('no file opts out of the formatter', async () => {
	const out: string[] = [];
	for (const path of tracked().filter((p) => /^src\/.*\.(ts|svelte)$/.test(p)))
		if (/prettier-ignore|biome-ignore(?:-all)? format/.test(await Bun.file(path).text()))
			out.push(path);
	expect(out).toEqual([]);
});
