// Between a film and the programs that cut it (engine/abi/program.wit): the film as rows, and what
// they answered as one timetable. Nothing here knows what a shot, a link or a light means: the
// programs work that out once for each version, and the page looks it up.
import type { VideoClip } from './clips';
import type { Lane } from './lanes';
import type { LightNow } from './light';
import type { CutAnswer } from './program';
import type { Cue } from './sound';

/** What the kernel takes: eye, look, field of view, brightness. */
export type Camera = number[];
export type Moment = { shot: string | null; second: number; camera: Camera; light: LightNow };
/** What a picture shows: the world's second, from where, and in what light if not the world's own. */
export type Shown = {
	second: number;
	camera: Camera;
	light?: LightNow;
	/** A drawn film shows its cover, which is no second of it. */
	cover?: boolean;
	/** Counts what else changed in the picture while the film stands: a video's own picture. */
	again?: number;
};
/** How many moments a second the programs answer for. */
const RATE = 60;
const EYES = ['eye_x', 'eye_y', 'eye_z', 'look_x', 'look_y', 'look_z', 'fov', 'bright'];
/** Where a film without a camera is seen from. */
const PLAIN = [4, 3, 6, 0, 0, 0, 35, 1];

const clean = (v: unknown) => String(v).split(/\s+/).join(' ').trim();
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object';

/** Every value in it by its path, a row for each: names and the value, tabs between them. */
export function rowsOf(value: unknown, path: string[] = []): string[] {
	if (value === undefined || value === null) return [];
	if (!isObject(value)) return [[...path, value].map(clean).join('\t')];
	if (Array.isArray(value) && !value.some(isObject)) return [[...path, value.join(' ')].join('\t')];
	const inside = Array.isArray(value)
		? value.map((v, i): [string, unknown] => [clean(v.id ?? i), v])
		: Object.entries(value);
	return inside.flatMap(([name, v]) => rowsOf(v, [...path, clean(name)]));
}

/** Rows read back. A Map keeps things in the order they were first named in, and what is said
 * again holds. */
class Table {
	value = '';
	all = new Map<string, Table>();
	static read(rows: string): Table {
		const root = new Table();
		for (const row of rows.split('\n')) {
			const names = row.split('\t');
			const value = names.pop() ?? '';
			if (!names.length) continue;
			let on = root;
			for (const name of names) {
				const next = on.all.get(name) ?? new Table();
				on.all.set(name, next);
				on = next;
			}
			on.value = value;
		}
		return root;
	}
	at = (name: string): Table => this.all.get(name) ?? new Table();
	text = (name: string) => this.at(name).value;
	num(name: string, plain = 0) {
		const n = Number.parseFloat(this.text(name));
		return Number.isFinite(n) ? n : plain;
	}
}

/** One program's numbers through the film: `names` of them for each moment. */
class Track {
	#at: Map<string, number>;
	#all: Float32Array;
	#wide: number;
	constructor({ names, track }: CutAnswer) {
		if (names.length ? track.length % names.length : track.length)
			throw new Error('A cut has numbers that belong to no name');
		this.#at = new Map(names.map((name, i) => [name, i]));
		this.#all = track;
		this.#wide = names.length;
	}
	get names() {
		return [...this.#at.keys()];
	}
	/** The number in a row, the last one when the film is over; NaN if there is none. */
	get(name: string, row: number): number {
		const i = this.#at.get(name);
		const rows = this.#all.length / this.#wide;
		if (i === undefined || !rows) return Number.NaN;
		return this.#all[Math.min(Math.max(row, 0), rows - 1) * this.#wide + i];
	}
}

/** What is to be seen and heard of a film, and when. */
export class Timetable {
	readonly seconds: number;
	readonly lanes: Lane[];
	readonly cues: Cue[];
	readonly clips: VideoClip[];
	/** What the say programs read. */
	readonly words: string;
	/** The film and all that its programs said of it: what the draw programs read. */
	readonly rows: string;
	#shots: string[];
	#tracks: Map<string, Track>;

	/** `rows` is what all of its programs said, one after the other. */
	constructor(rows: string, answers: readonly CutAnswer[], film: readonly string[] = []) {
		this.rows = [...film, rows].join('\n');
		const cut = Table.read(rows).at('cut');
		this.seconds = Math.max(cut.num('seconds'), 0);
		this.#shots = [...cut.at('shots').all.keys()];
		this.words = [...cut.at('say').all.values()]
			.map((r) => r.value.replaceAll('|', '\t'))
			.join('\n');
		this.lanes = [...cut.at('lanes').all].map(([id, lane]) => ({
			...{ id, kind: lane.text('kind'), name: lane.text('name'), empty: lane.text('empty') },
			clips: [...lane.at('clips').all].map(([id, c]) => ({
				...{ id, at: c.num('at'), seconds: c.num('seconds'), text: c.text('text') },
				...{ color: c.text('color') || undefined },
				goes: c.all.has('goes') ? c.text('goes') || null : undefined
			}))
		}));
		this.cues = [...cut.at('sounds').all.values()].map((s) => ({
			...{ sound: s.text('sound'), at: s.num('at'), seconds: s.num('seconds') },
			...{ skip: s.num('skip'), volume: Math.min(Math.max(s.num('volume', 1), 0), 2) },
			...{ in: s.num('in'), out: s.num('out') }
		}));
		this.clips = [...cut.at('clips').all].map(([id, c]) => ({
			...{ id, video: c.text('video'), at: c.num('at') },
			...{ seconds: c.num('seconds'), skip: c.num('skip'), in: c.num('in'), out: c.num('out') }
		}));
		const tracks = answers.map((a) => new Track(a));
		this.#tracks = new Map(tracks.flatMap((t) => t.names.map((name) => [name, t])));
	}

	/** A number at a second of the film, between the two moments it lies between. Over a cut nothing
	 * goes from one shot to the next: what comes before it goes on as it went. */
	#number(name: string, second: number): number {
		const track = this.#tracks.get(name);
		if (!track) return Number.NaN;
		const row = Math.floor(second * RATE + 1e-6);
		const t = Math.max(second * RATE - row, 0);
		const shot = (r: number) => this.#tracks.get('shot')?.get('shot', r);
		const now = track.get(name, row);
		const [a, b] = shot(row) === shot(row + 1) ? [row, row + 1] : [row - 1, row];
		const rise = shot(a) === shot(b) ? track.get(name, b) - track.get(name, a) : 0;
		return Number.isFinite(rise) ? now + rise * t : now;
	}

	/** Whether any of its programs says where the film is seen from. */
	get hasCamera() {
		return [...this.#tracks.keys()].some((name) => name.startsWith('camera.'));
	}

	at(second: number): Moment {
		const on = Math.min(Math.max(second, 0), this.seconds);
		const shot = this.#tracks.get('shot')?.get('shot', Math.floor(on * RATE + 1e-6)) ?? 0;
		const light = [...this.#tracks.keys()].flatMap((name): [string, number][] => {
			const n = name.startsWith('light.') ? this.#number(name, on) : Number.NaN;
			return Number.isFinite(n) ? [[name.slice('light.'.length), n]] : [];
		});
		const or = (n: number, plain: number) => (Number.isFinite(n) ? n : plain);
		return {
			shot: this.#shots[shot] ?? null,
			second: or(this.#number('world.second', on), 0),
			camera: EYES.map((name, i) => or(this.#number(`camera.${name}`, on), PLAIN[i])),
			light: Object.fromEntries(light)
		};
	}
}

/** Asks one program after the other; each reads what those before it said. */
export async function cutBy(
	film: string[],
	programs: readonly ((text: string) => Promise<CutAnswer>)[]
): Promise<Timetable> {
	const answers: CutAnswer[] = [];
	let text = film.join('\n');
	for (const ask of programs) {
		const answer = await ask(text);
		answers.push(answer);
		text += `\n${answer.rows.trimEnd()}`;
	}
	return new Timetable(answers.map((a) => a.rows).join('\n'), answers, film);
}
