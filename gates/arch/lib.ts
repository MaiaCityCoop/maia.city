// I-311 (slice I-330): the one way a measure in gates/arch reads the repository. Files are listed
// once, from what git tracks (the gates workspace also holds sources written from live, which no
// measure counts), each file is read once, and a measure prints its findings and count through
// report(). Not a gate by itself. A throwaway tree outside git (a measure's own test) is walked.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';

/** Every file under dir, for a tree git does not hold. */
const walk = (dir: string): string[] =>
	readdirSync(dir).flatMap((f) => {
		if (f === 'node_modules' || f === '.git') return [];
		const p = dir === '.' ? f : `${dir}/${f}`;
		return statSync(p).isDirectory() ? walk(p) : [p];
	});

// Fixtures can live outside Git. A broken index in a checkout must never switch to a walk.
const list = (): string[] => {
	if (!existsSync('.git')) {
		if (existsSync('bun.lock') || existsSync('bun.lockb'))
			throw new Error('Missing Git metadata for scanner checkout');
		return walk('.');
	}
	const paths = execFileSync('git', ['ls-files', '-z'], {
		encoding: 'utf8',
		maxBuffer: 64 * 1024 * 1024
	})
		.split('\0')
		.filter(Boolean);
	if (!paths.length) throw new Error('Empty Git index');
	for (const path of paths)
		if (!statSync(path).isFile()) throw new Error('Missing tracked file ' + path);
	return paths;
};

let all: string[] | undefined;
/** Every file git tracks that this checkout has, in git's order. */
export const tracked = () => (all ??= list());

/** Below a root, a folder or file whose name starts with a dot, or node_modules, is not read. */
const under = (path: string, root: string) =>
	path === root ||
	(path.startsWith(`${root}/`) &&
		!path
			.slice(root.length + 1)
			.split('/')
			.some((p) => p.startsWith('.') || p === 'node_modules'));

/** The tracked files in these folders (or these files themselves). */
export const files = (...roots: string[]) => {
	const paths = tracked().filter((f) => roots.some((r) => under(f, r)));
	if (!paths.length) throw new Error('No scanner inputs under ' + roots.join(', '));
	// Partial test fixtures select a union. In the actual package every required root must contribute.
	if (tracked().includes('bun.lock'))
		for (const root of roots) {
			if (root !== 'mods' && !paths.some((f) => under(f, root)))
				throw new Error('No scanner inputs under ' + root);
		}
	return paths;
};

const texts = new Map<string, string>();
/** Read once. An unreadable input must fail the measurement. */
export const text = (path: string) => {
	let t = texts.get(path);
	if (t === undefined) {
		t = readFileSync(path, 'utf8');
		texts.set(path, t);
	}
	return t;
};

/** The text with its comments blanked, so only code is matched and offsets keep their line. */
export const code = (src: string) =>
	src
		.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '))
		.replace(/(^|\s)\/\/.*$/gm, '$1');

/** The 1-based line an offset of the text sits on. */
export const lineOf = (src: string) => {
	const starts = [0];
	for (let i = 0; i < src.length; i++) if (src[i] === '\n') starts.push(i + 1);
	return (offset: number) => {
		let lo = 0;
		let hi = starts.length - 1;
		while (lo < hi) {
			const mid = (lo + hi + 1) >> 1;
			if (starts[mid]! <= offset) lo = mid;
			else hi = mid - 1;
		}
		return lo + 1;
	};
};

/** Prints each finding on stderr and the count on stdout (the judge reads it). */
export const report = (findings: readonly string[]) => {
	for (const f of findings) console.error(f);
	console.log(findings.length);
};
