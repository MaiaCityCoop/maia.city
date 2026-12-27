// Reads the city's code the way a visitor walks through a workshop: opens every file, looks at what
// it exports and at what is written above it, and follows the imports from the page to see what the
// running city really uses.
import { readFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { Glob } from 'bun';
import { LOG } from '../../film/log';
import type { Facts } from '../../plugs/slot';
import type { Files } from '../../plugs';
import { files } from '../../plugs/find';
import { whole } from '../../plugs/slots/parts';
import type { Module } from './eyes';

export const ROOT = new URL('../../', import.meta.url).pathname;
/** Where things are made. The film's other files are tools that start as soon as one opens them. */
const PLACES = ['engine/**/*.ts', 'film/episodes/*.ts', 'plugs/slots/*.ts'];
/** The page everything visible is reached from. */
const PAGE = 'page/main.ts';
/** A file that acts when it is opened is a program and no part: it draws, serves or waits for work. */
const ACTS = /^(?:await |document\.|addEventListener|self\.|postMessage|onmessage|globalThis\.)/m;
const TOOL = /process\.argv|\bBun\.\w|from 'playwright'|\.test'|bun:test/;

const text = (path: string): string | null => {
	try {
		return readFileSync(ROOT + path, 'utf8');
	} catch {
		return null;
	}
};

/** The files a file needs when it runs. Types leave nothing behind, so they do not count. */
export function usesOf(path: string, source: string): string[] {
	const out: string[] = [];
	const from =
		/(?:^|\n)\s*(?:import|export)\s+(?!type\b)[^'"]*?from\s+'(\.[^']+)'|import\(\s*'(\.[^']+)'\s*\)/g;
	for (const [all, still, later] of source.matchAll(from)) {
		// `import { type A, type B } from` brings nothing at all.
		const names = all.match(/\{([^}]*)\}/)?.[1]?.split(',');
		if (names?.every((n) => !n.trim() || n.trim().startsWith('type '))) continue;
		const at = normalize(join(dirname(path), (still ?? later)!));
		out.push(at);
	}
	return out;
}

const real = (path: string): string | undefined =>
	[path, `${path}.ts`, `${path}/index.ts`].find((p) => p.endsWith('.ts') && text(p) !== null);

/** Every file the page reaches, itself included. */
export function reached(from = PAGE): Set<string> {
	const out = new Set<string>();
	const open = [from];
	while (open.length) {
		const path = real(open.pop()!);
		if (!path || out.has(path)) continue;
		out.add(path);
		open.push(...usesOf(path, text(path)!));
	}
	return out;
}

/**
 * What a page reaches is not always what it shows. A part whose builder nobody calls lies there with
 * all its code and draws nothing: on this night 39,224 trees did so for two hours.
 */
export function idle(runs: ReadonlySet<string>): string[] {
	const indexes = [...runs].filter((path) => /^engine\/[^/]+\/index\.ts$/.test(path));
	return indexes.flatMap((path) => {
		const folder = path.slice(0, -'index.ts'.length);
		const builders = [...text(path)!.matchAll(/^export const (build\w+): Build\b/gm)];
		if (!builders.length) return [];
		const others = [...runs].filter((p) => !p.startsWith(folder)).map((p) => text(p)!);
		const called = builders.some(([, name]) =>
			others.some((source) => new RegExp(`\\b${name}\\b`).test(source))
		);
		return called ? [] : [folder];
	});
}

const plainText = (comment: string) =>
	comment
		.replace(/^\s*(?:\/\*\*?|\*\/|\*|\/\/)\s?|\s*\*\/\s*$/gm, '')
		.replace(/\s+/g, ' ')
		.trim();

/** The comment a file begins with, and the comments that stand right above a name. */
export function commentsOf(source: string): Pick<Module, 'head' | 'notes'> {
	const head = plainText(source.match(/^(?:\/\/[^\n]*\n)+/)?.[0] ?? '');
	const notes: Record<string, string> = {};
	const above =
		/((?:^[ \t]*\/\/[^\n]*\n)+|^[ \t]*\/\*\*(?:[^*]|\*(?!\/))*\*\/\s*\n)[ \t]*(?:export const )?'?([\w-]+)'?\s*[:=(]/gm;
	for (const [, comment, name] of source.slice(head ? source.indexOf('\n') : 0).matchAll(above))
		notes[name!] ??= plainText(comment!);
	return { head, notes };
}

/** The layers of the picture a file fills: 'trees', 'people'. */
const layersOf = (source: string) =>
	[...source.matchAll(/^\s*layer: '(\w+)'/gm)].map(([, layer]) => layer!);

/** Layers the city hands to a builder itself, by the builder's file: `add('map', buildGround(…))`. */
function filled(runs: ReadonlySet<string>): Map<string, string[]> {
	const out = new Map<string, string[]>();
	for (const path of runs) {
		const source = text(path)!;
		for (const [, layer, name] of source.matchAll(/\badd\(\s*'(\w+)',\s*(build\w+)\(/g)) {
			const from = source.match(new RegExp(`\\{[^}]*\\b${name}\\b[^}]*\\} from '(\\.[^']+)'`))?.[1];
			const file = from && real(normalize(join(dirname(path), from)));
			if (file) out.set(file, [...(out.get(file) ?? []), layer!]);
		}
	}
	return out;
}

/** Opens every file that makes something. What does not open is told and left out, never hidden. */
export async function modules(say: (trouble: string) => void = console.warn): Promise<Module[]> {
	const runs = reached();
	const resting = idle(runs);
	const given = filled(runs);
	const sleeps = (path: string) => runs.has(path) && resting.some((f) => path.startsWith(f));
	const paths = PLACES.flatMap((place) => [...new Glob(place).scanSync(ROOT)]).sort();
	const out: Module[] = [];
	for (const path of paths) {
		const source = text(path);
		if (source === null || ACTS.test(source) || TOOL.test(source)) continue;
		try {
			const made = (await import(ROOT + path)) as Record<string, unknown>;
			const uses = usesOf(path, source).flatMap((p) => real(p) ?? []);
			out.push({
				path,
				...commentsOf(source),
				runs: runs.has(path) && !sleeps(path),
				rests: sleeps(path),
				layers: [...new Set([...layersOf(source), ...(given.get(path) ?? [])])],
				uses,
				out: { ...made }
			});
		} catch (error) {
			say(
				`${path} does not open: ${String(error instanceof Error ? error.message : error).split('\n')[0]}`
			);
		}
	}
	return out;
}

/** Kept parts say only the time; the story log knows the day. */
const dated = (path: string, at: string) => {
	const day = LOG.find(({ versions = [] }) => versions.includes(path))?.at.slice(0, 10);
	return /^\d\d:\d\d$/.test(at) && day ? `${day}T${at}Z` : at;
};
/** The facts of every kept plug and every kept part, by '<slot>/<name>'. */
export async function kept(
	all: Files = { ...files(), ...whole() }
): Promise<Record<string, Facts>> {
	const rows = Object.entries(all).map(async ([path, load]) => {
		const facts = (await load()).default as Facts;
		const name = path.replace(/\.json$/, '');
		return [name, { ...facts, at: dated(name, facts.at) }] as const;
	});
	return Object.fromEntries(await Promise.all(rows));
}
