// The stand-alone page: a folder that holds everything the city asks for, wherever it is put.
import { afterAll, expect, test } from 'bun:test';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildPage } from '../page/build';
import { files } from '../page/files';

const out = mkdtempSync(join(tmpdir(), 'munich-page-'));
afterAll(() => rmSync(out, { recursive: true }));

test('the page brings river, lake and grown surfaces along, and names them beside itself', async () => {
	await buildPage(out);
	const { kept, ...own } = files as Record<string, string> & { kept: Record<string, string> };
	for (const file of [...Object.values(own), ...Object.values(kept)]) {
		expect(file.startsWith('assets/')).toBe(true);
		expect(existsSync(join(out, file))).toBe(true);
	}
	expect(Object.keys(own)).toEqual(expect.arrayContaining(['water', 'lake', 'buildings']));
	expect(existsSync(join(out, 'assets/materials/grown.bin'))).toBe(true);
	// The photographs the surfaces were measured against stay at home.
	expect(existsSync(join(out, 'assets/materials/photos.bin'))).toBe(false);
	const script = readFileSync(join(out, 'munich.js'), 'utf8');
	expect(script).not.toContain('../../assets/');
	expect(script).toContain('"assets/materials/grown.bin"');
}, 60_000);
