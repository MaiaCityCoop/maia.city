// Reads the log of the work and the pictures taken beside it, and writes down for each folder of the
// city the states in which it really was another. Moving a line break is no other state.
import { readdirSync } from 'node:fs';
import type { Night, Step } from '../../library/history';
import { areaOf } from '../../library/history';
import { short } from '../../library/words';

/** Where every minute of the work was kept, and the commit before the city began. */
export const STEPS = { ref: 'refs/munich/steps', after: '73eae42' };
const MARK = '\u0001';

type Lines = { less: string[]; more: string[] };
type File = { path: string; blob: string; born: boolean; hunks: Lines[] };
type Commit = { step: string; at: number; by: string; says: string; files: File[] };

/** The text of `git log -p -U0 --full-index`, as commits with what each file lost and got. */
export function parse(text: string): Commit[] {
	return text
		.split(MARK)
		.slice(1)
		.map((part) => {
			const [head = '', ...lines] = part.split('\n');
			const [step = '', at = '', by = '', says = ''] = head.split('\t');
			const files: File[] = [];
			for (const line of lines) {
				const file = files.at(-1);
				const hunk = file?.hunks.at(-1);
				const path = line.match(/^diff --git a\/munich\/(.+) b\/munich\/\1$/)?.[1];
				if (path) files.push({ path, blob: '', born: false, hunks: [] });
				else if (!file) continue;
				else if (line.startsWith('@@')) file.hunks.push({ less: [], more: [] });
				else if (!hunk) {
					if (line.startsWith('new file')) file.born = true;
					file.blob = line.match(/^index [\da-f]+\.\.([\da-f]+)/)?.[1] ?? file.blob;
				} else if (line[0] === '-') hunk.less.push(line.slice(1));
				else if (line[0] === '+') hunk.more.push(line.slice(1));
			}
			return { step, at: Number(at), by, says, files };
		});
}

const gone = (file: File) => /^0*$/.test(file.blob);
/** Without spaces, and without the commas and brackets that a formatter puts in and takes out. */
const bare = (lines: readonly string[]) => lines.join('').replace(/[\s,()]/g, '');
const changed = ({ hunks, born, blob }: File) =>
	born ||
	(blob && !hunks.length) ||
	bare(hunks.flatMap((h) => h.less)) !== bare(hunks.flatMap((h) => h.more));

const NUMBER = /(?<![\w#.])-?\d[\d_]*(?:\.\d+)?(?![\w.])/g;
const isComment = (line: string) => /^\s*(?:\/\/|\/?\*)/.test(line);
const CODE = /\.(?:ts|glsl)$/;

/** What a number is called: the name it is given to, never the function it is handed to. */
function wordFor(before: string): string | undefined {
	const given = before.match(/([A-Za-z_]\w{2,})(?:\[\w*\])?\s*(?:[-+*/]?=|:)[^=:;]*$/)?.[1];
	return given ?? before.match(/([A-Za-z]{3,})[^A-Za-z(]*$/)?.[1];
}

/** 'deep 16.2 → 16.4': numbers that changed in lines that else stayed as they were. */
export function numbersOf(files: readonly File[], most = 4): string[] {
	const out: string[] = [];
	for (const { path, hunks } of files) {
		if (!CODE.test(path) || /^(?:gates|bake)\//.test(path)) continue;
		for (const { less, more } of hunks) {
			const left = new Map(
				less.filter((l) => !isComment(l)).map((l) => [l.replace(NUMBER, '#').trim(), l])
			);
			for (const line of more) {
				const was = left.get(line.replace(NUMBER, '#').trim());
				if (!was || was.trim() === line.trim()) continue;
				const [a, b] = [was, line].map((l) => [...l.matchAll(NUMBER)]);
				b!.forEach((hit, i) => {
					const [from, to] = [
						Number(a![i]![0].replaceAll('_', '')),
						Number(hit[0].replaceAll('_', ''))
					];
					const word = wordFor(line.slice(0, hit.index));
					if (from !== to && word) out.push(`${word} ${short(from)} → ${short(to)}`);
				});
			}
		}
	}
	return [...new Set(out)].slice(0, most);
}

const REASON =
	/\b(?:because|so that|otherwise|or else|without|would|never|too (?:many|much|dark|bright|long|slow))\b/i;
/** A reason written into the code that same minute: a new comment in a file that was there before. */
export function reasonOf(files: readonly File[]): string | undefined {
	for (const { path, hunks, born } of files) {
		if (born || !CODE.test(path) || path.startsWith('gates/')) continue;
		const old = bare(hunks.flatMap((h) => h.less));
		for (const { more } of hunks) {
			const at = more.findIndex(isComment);
			if (at < 0) continue;
			const end = more.findIndex((line, i) => i > at && !isComment(line));
			const words = more
				.slice(at, end < 0 ? undefined : end)
				.map((line) => line.replace(/^\s*(?:\/\/|\/\*\*?|\*\/?)\s?|\s*\*\/\s*$/g, ''));
			const text = words.join(' ').trim();
			const hit = text.split(/(?<=[.!?])\s+/).find((s) => REASON.test(s) && s.length < 200);
			if (hit && !old.includes(bare([hit]))) return hit;
		}
	}
}

export type Picture = { file: string; area: string; at: number };
/** Teams that took pictures under another word than their folder's. */
const TEAMS: Record<string, string> = { banks: 'riverside', rooms: 'rooms', boats: 'play' };
/** '<team>-<view>-<seconds>.jpg', as the watcher beside the work named them. */
export function picturesIn(folder: string): Picture[] {
	return readdirSync(folder).flatMap((file) => {
		const [, team, at] = file.match(/^([a-z]+)-.*?(\d{10})\.(?:jpg|png)$/) ?? [];
		// 'ref' and 'truth' hold other people's photographs. They helped the work and stay there.
		return team && !/ref|truth/.test(file)
			? [{ file, area: TEAMS[team] ?? team, at: Number(at) }]
			: [];
	});
}
/** Ten minutes: a picture taken later shows another city. */
const FAR = 600;
function pictureFor(from: number, to: number, all: readonly Picture[]): Step['picture'] {
	const off = (p: Picture) => p.at - from;
	const during = all.filter((p) => p.at >= from && p.at < to && off(p) <= FAR);
	const near = during.length ? during : all.filter((p) => Math.abs(off(p)) <= FAR);
	const best = near.toSorted((a, b) => Math.abs(off(a)) - Math.abs(off(b)))[0];
	return best && { file: best.file, off: off(best) };
}

const minute = (at: number) => `${new Date(at * 1000).toISOString().slice(0, 16)}Z`;
const lines = (files: readonly File[], side: keyof Lines) =>
	files.reduce((sum, { hunks }) => sum + hunks.reduce((n, h) => n + h[side].length, 0), 0);

/** The states of every folder, each with what made it another one. */
export function nightOf(commits: readonly Commit[], pictures: readonly Picture[] = []): Night {
	const files: string[] = [];
	const areas: Night['areas'] = {};
	const blobs = new Map<string, Map<string, string>>();
	const seen = new Map<string, Map<string, string>>();
	const index = (path: string) => {
		const at = files.indexOf(path);
		return at < 0 ? files.push(path) - 1 : at;
	};
	const times = new Map<Step, number>();
	for (const commit of commits) {
		const touched = Object.groupBy(commit.files, ({ path }) => areaOf(path));
		for (const [area, all = []] of Object.entries(touched)) {
			const now = blobs.get(area) ?? new Map<string, string>();
			blobs.set(area, now);
			for (const file of all) gone(file) ? now.delete(file.path) : now.set(file.path, file.blob);
			const real = all.filter(changed);
			if (!real.length) continue;
			const print = [...now].sort().join(';');
			const before = seen.get(area) ?? new Map<string, string>();
			seen.set(area, before);
			const back = before.get(print);
			if (!back) before.set(print, commit.step);
			const made = real.filter((f) => f.born).map((f) => index(f.path));
			const left = real.filter(gone).map((f) => index(f.path));
			const [numbers, why] = [numbersOf(real), reasonOf(real)];
			const step: Step = {
				at: minute(commit.at),
				...{ step: commit.step, by: commit.by },
				...(!commit.says.startsWith('munich at ') && { says: commit.says }),
				files: real.map((f) => index(f.path)),
				...(made.length && { made }),
				...(left.length && { gone: left }),
				...{ more: lines(real, 'more'), less: lines(real, 'less') },
				...(numbers.length && { numbers }),
				...(why && { why }),
				...(back && { back })
			};
			times.set(step, commit.at);
			(areas[area] ??= []).push(step);
		}
	}
	for (const [area, steps] of Object.entries(areas)) {
		const mine = pictures.filter((p) => p.area === area);
		steps.forEach((step, i) => {
			const until = times.get(steps[i + 1]!) ?? Number.POSITIVE_INFINITY;
			const picture = pictureFor(times.get(step)!, until, mine);
			if (picture) step.picture = picture;
		});
	}
	return { files, areas };
}

/** Asks git; null where the log of the work is not here, as in every fresh clone. */
export function readLog({ ref, after } = STEPS, cwd = import.meta.dir): string | null {
	const flags = ['-p', '-U0', '-w', '--no-renames', '--no-ext-diff', '--no-color', '--abbrev=7'];
	const what = [
		...flags,
		'--full-index',
		'--first-parent',
		'--reverse',
		`--format=${MARK}%h%x09%at%x09%an%x09%s`
	];
	const cmd = ['git', 'log', ...what, ref, `^${after}`, '--', ':/munich'];
	const done = Bun.spawnSync(cmd, { cwd, stderr: 'ignore' });
	return done.success ? done.stdout.toString() : null;
}
