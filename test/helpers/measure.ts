import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dir, '../..');
type Run = { count: number; log: string };
export const measure = (name: string, cwd = ROOT): Run => {
	const r = Bun.spawnSync(['bun', join(ROOT, 'gates/arch', `${name}.ts`)], { cwd });
	return { count: scannerCount(r, name), log: r.stderr.toString() };
};
export const scannerCount = (
	r: { stdout: Uint8Array; stderr: Uint8Array; exitCode: number | null },
	name = 'scanner'
) => {
	const value = Buffer.from(r.stdout).toString().trim();
	if (r.exitCode !== 0 || !Number.isSafeInteger(Number(value)) || !/^\d+$/.test(value))
		throw new Error(name + ' did not return a count: ' + r.stderr.toString());
	return Number(value);
};
export const on = (
	files: Record<string, string>,
	name: string,
	setup?: (dir: string) => void
): Run => {
	const dir = mkdtempSync(join(tmpdir(), 'maia-measure-'));
	try {
		for (const [path, text] of Object.entries(files)) {
			mkdirSync(dirname(join(dir, path)), { recursive: true });
			writeFileSync(join(dir, path), text);
		}
		setup?.(dir);
		return measure(name, dir);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
};
