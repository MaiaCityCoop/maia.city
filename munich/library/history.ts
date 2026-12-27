// The line of versions behind a thing: what each was made from, when, by whom, what changed and
// why, what was broken. It is worked out from three witnesses: the plugs' own files, the whole parts
// that were kept, and the log of the work. And two versions can be joined, number by number.
import type { Entry } from '../film/log';
import type { State, Thing } from './catalogue';
import { type Change, changes } from './compare';
import { slug } from './words';

/** One state of a folder that really was another than the one before; formatting does not count. */
export type Step = {
	at: string;
	/** Its name in the log of the work. */
	step: string;
	by: string;
	/** What was written about it, if anybody wrote something. */
	says?: string;
	/** Places in `Night.files`: changed, new and taken away. */
	files: number[];
	made?: number[];
	gone?: number[];
	/** Lines more and lines less. */
	more: number;
	less: number;
	/** Numbers that changed inside lines that else stayed: 'deep 16.2 → 16.4'. */
	numbers?: string[];
	/** A reason that was written into the code in the same minute. */
	why?: string;
	/** The picture nearest in time, and how many seconds later it was taken; before is negative. */
	picture?: { file: string; off: number };
	/** The earlier step it is identical to: somebody went back. */
	back?: string;
};
export type Night = {
	files: string[];
	areas: Record<string, Step[]>;
	/** All pictures as one, night.webp: equal pieces row by row, `across` in a row, by file name. */
	sheet?: { wide: number; high: number; across: number; files: string[] };
};

/** One line for each folder, after a first one with the names all of them use. */
export const writtenNight = ({ files, sheet, areas }: Night): string =>
	`${[{ files, sheet }, ...Object.entries(areas).map(([area, steps]) => ({ area, steps }))]
		.map((line) => JSON.stringify(line))
		.join('\n')}\n`;
export function readNight(text: string): Night {
	const [head = '{"files":[]}', ...lines] = text.split('\n').filter(Boolean);
	const areas = lines.map((line): { area: string; steps: Step[] } => JSON.parse(line));
	return { ...JSON.parse(head), areas: Object.fromEntries(areas.map((a) => [a.area, a.steps])) };
}

/** Where on the sheet a step's picture lies, in pixels; nothing if it is not on it. */
export function pieceOf({ sheet }: Night, file: string): [x: number, y: number] | null {
	const at = sheet?.files.indexOf(file) ?? -1;
	if (!sheet || at < 0) return null;
	return [(at % sheet.across) * sheet.wide, Math.floor(at / sheet.across) * sheet.high];
}

/** The folder whose steps tell of a file: 'engine/sky/clouds.ts' is told by 'sky'. */
export function areaOf(path: string): string {
	const [first = '', second = ''] = path.split('/');
	return (first === 'engine' ? second : first).replace(/\.\w+$/, '');
}

export type Version = {
	/** 'trees.species.lime@fine-f13c4a3cfa85', '…@own' for the city's own, '…~22:04' for a step. */
	id: string;
	name: string;
	/** Plugs, parts and the city's own can stand in the city. A step of the work can only be read. */
	kind: 'own' | 'plug' | 'part' | 'step';
	at: string;
	by: string;
	says: string;
	why?: string;
	broke?: string;
	state: State;
	/** What it was made from. None: it is the first, two: they were joined. */
	before: string[];
	/** False where nobody wrote down what it was made from, and only the clock says so. */
	sure: boolean;
	/** What changed since `before`, as numbers and in words. */
	changes: Change[];
	words: string[];
	picture?: string;
	thing?: unknown;
};

const time = (at: string) => at.slice(11, 16);
const byTime = (a: Version, b: Version) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0);
const some = (n: number, one: string, many = `${one}s`) =>
	`${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

/** What a step did, in one line of plain words. */
export function stepWords(step: Step, files: readonly string[]): string[] {
	const { made = [], gone = [], more, less, numbers = [], back } = step;
	if (back) return ['Back to what it was before.'];
	const old = step.files.length - made.length - gone.length;
	const parts = [
		...(made.length ? [`${some(made.length, 'new file')}`] : []),
		...(old ? [`${some(old, 'file')} changed`] : []),
		...(gone.length ? [`${some(gone.length, 'file')} taken away`] : [])
	];
	const names = [...made, ...step.files.filter((f) => !made.includes(f))].slice(0, 3);
	const which = names
		.map((f) =>
			files[f]!.split('/')
				.at(-1)!
				.replace(/\.\w+$/, '')
		)
		.join(', ');
	return [
		`${parts.join(', ')}: ${which}${step.files.length > 3 ? ' and more' : ''}`,
		`${some(more, 'line')} more, ${less.toLocaleString('en-US')} less`,
		...numbers
	];
}

/**
 * The steps of the night that touched a thing. One with a file of its own, as a landmark has, gets
 * the steps of that file; the others get those of their folder.
 */
export function stepsOf(thing: Thing, night: Night): Version[] {
	const engine = thing.from.filter((path) => path.startsWith('engine/'));
	const paths = engine.length ? engine : thing.from.filter((path) => path.startsWith('film/'));
	const words = slug(thing.slot ? thing.slot.split('.').at(-1)! : thing.id).replaceAll('-', '');
	const area = areaOf(paths[0] ?? '');
	const lone = paths.filter((path) => {
		const word = path
			.split('/')
			.at(-1)!
			.replace(/^\d+-|\.\w+$/g, '');
		return areaOf(path) === area && word.length > 3 && words.includes(word.replaceAll('-', ''));
	});
	const own = new Set(lone.map((path) => night.files.indexOf(path)).filter((i) => i >= 0));
	const steps = (night.areas[area] ?? []).filter(
		({ files }) => !own.size || files.some((f) => own.has(f))
	);
	const id = (step: Step) => `${thing.id}~${step.step}`;
	return steps.map((step, i) => ({
		id: id(step),
		name: time(step.at),
		kind: 'step',
		at: step.at,
		by: step.by,
		says: step.says ?? `As it stood at ${time(step.at)}.`,
		...(step.why && { why: step.why }),
		state: 'kept',
		before: i ? [id(steps[i - 1]!)] : [],
		sure: true,
		changes: [],
		words: stepWords(step, night.files),
		...(step.picture && { picture: step.picture.file })
	}));
}

/** What the story log tells of a kept part: what was wrong before it and what cured that. */
function reason(id: string, log: readonly Entry[]): string | undefined {
	const told = log.find(({ versions = [] }) => versions.length > 1 && versions.at(-1) === id);
	return told?.broke && `${told.broke} ${told.worked ?? ''}`.trim();
}

/**
 * Every version of one thing, the oldest first. `all` is the whole shelf; the plugs and parts for
 * the same slot are its line, and the city's own is a version like any other.
 */
export function historyOf(
	thing: Thing,
	all: readonly Thing[],
	log: readonly Entry[] = []
): Version[] {
	const slot = thing.slot ?? thing.id;
	const line = all.filter((t) => (t.slot ?? t.id) === slot);
	const own = line.find((t) => !t.plug);
	const kept = line.filter((t) => t.plug).sort((a, b) => (a.at < b.at ? -1 : 1));
	// A whole part grew out of the one before it; the city's own came last. Of things made of
	// numbers the city's own came first: a draft says only what differs from it.
	const whole = !slot.includes('.');
	const ownId = `${slot}@own`;
	const byId = new Map(line.map((t) => [t.plug ? t.id : ownId, t]));
	const out: Version[] = [];
	const add = (t: Thing, id: string, before: string[], sure: boolean) => {
		const from = before.map((b) => byId.get(b)).filter((b) => b !== undefined);
		const diff = from.flatMap((b) => (b.thing && t.thing ? changes(b.thing, t.thing) : []));
		const why = reason(`${slot}/${t.plug}`, log);
		out.push({
			id,
			name: t.plug?.replace(/-[\da-f]{12}$/, '') ?? 'own',
			kind: t.plug ? (whole ? 'part' : 'plug') : 'own',
			...{ at: t.at, by: t.by, says: t.says, state: t.state, before, sure },
			...(why && { why }),
			...(t.broke && { broke: t.broke }),
			changes: diff,
			words: diff.map((c) => c.words),
			...(t.thing !== undefined && { thing: t.thing })
		});
	};
	if (own && !whole) add(own, ownId, [], true);
	kept.forEach((t, i) => {
		const told = t.before
			?.map((b) => (byId.has(b) ? b : `${slot}@${b}`))
			.filter((b) => byId.has(b));
		const last = whole ? kept[i - 1]?.id : own && ownId;
		add(t, t.id, told?.length ? told : last ? [last] : [], !!told?.length || !last);
	});
	if (own && whole) add(own, ownId, kept.length ? [kept.at(-1)!.id] : [], !kept.length);
	return out;
}

/** The versions as a drawing: each stands in a lane, and a branch gets a lane of its own. */
export function lanes(versions: readonly Version[]): { version: Version; lane: number }[] {
	const lane = new Map<string, number>();
	const tips: (string | null)[] = [];
	const here = new Set(versions.map((v) => v.id));
	return versions.map((version) => {
		const from = version.before.filter((b) => here.has(b));
		let at = tips.findIndex((tip) => tip !== null && from.includes(tip));
		if (at < 0) at = tips.indexOf(null) < 0 ? tips.length : tips.indexOf(null);
		tips[at] = version.id;
		// Lines that are joined here end here.
		tips.forEach((tip, i) => {
			if (i !== at && tip && from.includes(tip)) tips[i] = null;
		});
		lane.set(version.id, at);
		return { version, lane: at };
	});
}

/** Versions made from the same one by different hands: where the line parts. */
export function branches(versions: readonly Version[]): Map<string, Version[]> {
	const out = new Map<string, Version[]>();
	for (const version of versions.toSorted(byTime))
		for (const from of version.before) out.set(from, [...(out.get(from) ?? []), version]);
	return new Map([...out].filter(([, all]) => all.length > 1));
}

/** The nearest version both were made from, or nothing if they never met. */
export function sharedStart(
	a: string,
	b: string,
	versions: readonly Version[]
): Version | undefined {
	const by = new Map(versions.map((v) => [v.id, v]));
	const up = (id: string): string[] => {
		const seen: string[] = [];
		const open = [id];
		while (open.length) {
			const now = open.shift()!;
			if (seen.includes(now) || !by.has(now)) continue;
			seen.push(now);
			open.push(...by.get(now)!.before);
		}
		return seen;
	};
	const mine = new Set(up(a));
	const hit = up(b).find((id) => mine.has(id));
	return hit ? by.get(hit) : undefined;
}
