// What differs between two versions, in words a person or an agent can read: settings by their
// path, files by their lines. The lines come from Loro's own text diff. And from it the one thing
// Loro does not say when it merges: where both sides changed the same place.
import { type Delta, type LoroDoc, LoroText } from 'loro-crdt/base64';
import type { Changes, Conflict, DataChange, FileChange, Hunk, Json } from '../shared';
import { content } from './versions';

const text = (v: unknown) => (v === undefined ? 'nothing' : JSON.stringify(v));

/** Every setting by its path; an item of a list by its id, and the order of the ids by itself. */
export function flat(value: unknown, at = '', out = new Map<string, Json>()) {
	if (
		Array.isArray(value) &&
		value.length &&
		value.every((v) => v && typeof v === 'object' && 'id' in v)
	) {
		out.set(
			`${at}[]`,
			value.map((v) => v.id)
		);
		for (const item of value) flat(item, `${at}.${item.id}`, out);
	} else if (value && typeof value === 'object' && !Array.isArray(value)) {
		for (const [key, v] of Object.entries(value)) flat(v, at ? `${at}.${key}` : key, out);
	} else out.set(at, value as Json);
	return out;
}

function dataChanges(a: unknown, b: unknown): DataChange[] {
	const [x, y] = [flat(a), flat(b)];
	return [...new Set([...x.keys(), ...y.keys()])]
		.filter((path) => text(x.get(path)) !== text(y.get(path)))
		.sort()
		.map((path) => ({ path, from: x.get(path), to: y.get(path) }));
}

/** The number of the line that character `at` of `s` is on, 0 the first. */
const lineAt = (s: string, at: number) => s.slice(0, at).split('\n').length - 1;

/** Loro's delta as whole lines out and in. */
export function hunksOf(a: string, b: string, delta: Delta<string>[]): Hunk[] {
	const spans: { a: [number, number]; b: [number, number] }[] = [];
	let [i, j] = [0, 0];
	for (const d of delta) {
		if (d.retain) [i, j] = [i + d.retain, j + d.retain];
		const [out, into] = [d.delete ?? 0, d.insert?.length ?? 0];
		if (!out && !into) continue;
		const span = {
			a: [lineAt(a, i), lineAt(a, i + out) + 1] as [number, number],
			b: [lineAt(b, j), lineAt(b, j + into) + 1] as [number, number]
		};
		const last = spans.at(-1);
		if (last && span.a[0] <= last.a[1] && span.b[0] <= last.b[1]) {
			last.a[1] = Math.max(last.a[1], span.a[1]);
			last.b[1] = Math.max(last.b[1], span.b[1]);
		} else spans.push(span);
		[i, j] = [i + out, j + into];
	}
	const [x, y] = [a.split('\n'), b.split('\n')];
	return spans.map((s) => trim(s.a[0], x.slice(...s.a), y.slice(...s.b)));
}

/** Without the lines at both ends that are the same on both sides. */
function trim(line: number, out: string[], into: string[]): Hunk {
	while (out.length && into.length && out[0] === into[0]) {
		out.shift();
		into.shift();
		line++;
	}
	while (out.length && into.length && out.at(-1) === into.at(-1)) {
		out.pop();
		into.pop();
	}
	return { line: line + 1, out, in: into };
}

function fileChanges(doc: LoroDoc, a: LoroDoc, b: LoroDoc): FileChange[] {
	const [x, y] = [content(a).files, content(b).files];
	const deltas = new Map(doc.diff(a.frontiers(), b.frontiers(), true));
	const changed: FileChange[] = [];
	for (const path of [...new Set([...Object.keys(x), ...Object.keys(y)])].sort()) {
		const [from, to] = [x[path], y[path]];
		if (from === to) continue;
		const whole = { line: 1, out: from?.split('\n') ?? [], in: to?.split('\n') ?? [] };
		const [was, is] = [a, b].map((d) => d.getMap('files').get(path));
		const one = was instanceof LoroText && is instanceof LoroText && was.id === is.id;
		const delta = one ? deltas.get(was.id) : undefined;
		changed.push({
			path,
			change: from === undefined ? 'added' : to === undefined ? 'removed' : 'edited',
			hunks: delta?.type === 'text' ? hunksOf(from, to, delta.diff) : [whole]
		});
	}
	return changed;
}

/** From `a` to `b`, both forks of `doc`. */
export const compare = (doc: LoroDoc, a: LoroDoc, b: LoroDoc): Changes => ({
	data: dataChanges(content(a).data, content(b).data),
	files: fileChanges(doc, a, b)
});

/** Whether two edits of one text touch: a line both changed, or both wrote at the same place. */
const touch = (a: Hunk, b: Hunk) =>
	a.line <= b.line + Math.max(b.out.length - 1, 0) &&
	b.line <= a.line + Math.max(a.out.length - 1, 0);
const inside = (a: string, b: string) => a === b || a.startsWith(`${b}.`) || b.startsWith(`${a}.`);
const shown = (h: Hunk) => (h.in.length ? h.in.join('\n').slice(0, 300) : 'nothing');

/** Every one of `a` beside every one of `b`. */
const pairs = <A, B>(a: A[], b: B[]) => a.flatMap((x) => b.map((y): [A, B] => [x, y]));

/** The places that both sides changed since `base`, and not to the same. */
export function conflicts(into: Changes, from: Changes): Conflict[] {
	const data = pairs(into.data, from.data)
		.filter(([a, b]) => inside(a.path, b.path))
		.filter(([a, b]) => a.path !== b.path || text(a.to) !== text(b.to))
		.map(([a, b]) => ({ path: a.path, into: text(a.to), from: text(b.to) }));
	const files = pairs(into.files, from.files)
		.filter(([a, b]) => a.path === b.path)
		.flatMap(([a, b]) =>
			pairs(a.hunks, b.hunks)
				.filter(([x, y]) => touch(x, y) && text(x) !== text(y))
				.map(([x, y]) => ({ path: `${a.path}:${x.line}`, into: shown(x), from: shown(y) }))
		);
	return [...data, ...files];
}
