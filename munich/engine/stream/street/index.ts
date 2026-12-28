// The furniture of all streets, for a city that comes as one goes. None of it has to come: every lamp
// and every bench of Munich is known from the start by a few bytes (data.ts), and what is in view is
// chosen anew in every frame, as in the whole city (people/drawn.ts). So a lamp at the end of an
// avenue shines from wherever one looks, and the page need not plan the streets, which takes a phone
// seconds.
import { type DataTexture, Group, type IUniform, type Mesh } from 'three';
import { load } from '../../../city/pack';
import type { Season } from '../../../film/types';
import { isPost } from '../../body';
import type { Member } from '../../move/offers';
import { Solids } from '../../move/solids';
import type { Indoors } from '../../move/space';
import type { Frame, Turn } from '../../part';
import type { Kit } from '../../parts';
import { SCENES } from '../../people/crowd';
import { Furnishing, type Moulded, moulding } from '../../people/drawn';
import { halos, type Lamps, LampLight, lampsOf } from '../../people/lamplight';
import { Library, table } from '../../people/library';
import { PER_THING, THING_ROW } from '../../people/thing-glsl';
import { writeRow } from '../../people/things';
import { once } from '../../render/once';
import { bodyOfThing } from '../../solid/street';
import type { Stream } from '../index';
import { Nearby } from '../nearby';
import { type Standing, Street, type StreetFile, type StreetMeta, SUMMER } from './data';

/** Metres around the eye in which things have their bodies ahead, and how far it goes before they
 * are looked up anew. */
const ROUND = 60;
const STEP = 24;
/** Under all ground: there a lamp of a place that something else has taken lights nothing. */
const AWAY = -1e5;

/** Dots of a row of the table of things. */
const WIDE = THING_ROW * PER_THING;
type Ready = { things: Street; rows: Float32Array; library: Library; models: Moulded };

export class Furniture implements Member {
	readonly layer = 'people';
	readonly object = new Group();
	readonly things: Street;
	/** What stops whoever walks, around the eye and wherever somebody asks (nearby.ts). */
	readonly indoors: Indoors;
	private readonly near = new Nearby((x, z, r) => this.around(x, z, r), ROUND, STEP);
	private readonly drawn: Furnishing;
	private readonly lamps: Lamps;
	private readonly lampAt: { i: number; y: number }[];
	private readonly shine: Mesh;
	private readonly books: DataTexture[];
	/** Takes the light of the lamps out of the picture again. */
	private readonly leave: () => void;
	private season?: Season;

	private constructor(
		{ things, rows, library, models }: Ready,
		private readonly stream: Pick<Stream, 'eye'>,
		pass: Kit['pass']
	) {
		this.things = things;
		this.books = [once(table(rows, WIDE, rows.length / WIDE / 4)), library.texture()];
		const uniforms: Record<string, IUniform> = {
			uLibrary: { value: this.books[1] },
			uCrowd: { value: new Float32Array(SCENES.length) }
		};
		this.drawn = new Furnishing(things, models, this.books[0]!, uniforms);
		const lamps = this.things.lamps().map((i) => this.things.thing(i));
		this.lamps = lampsOf(shining(lamps, rows));
		this.lampAt = lamps.map(({ i }, k) => ({ i, y: this.lamps.at.getY(k) }));
		this.shine = halos(this.lamps);
		this.leave = pass(new LampLight(this.lamps, () => this.object.visible));
		this.object.name = 'street';
		this.object.add(this.drawn.object, this.shine);
		this.indoors = { floor: () => null, free: () => null, solids: () => this.near };
	}

	/** Moulds the models and writes down where each thing stands, in small steps. */
	static *open(
		file: StreetFile,
		stream: Pick<Stream, 'eye'>,
		pass: Kit['pass']
	): Generator<void, Furniture> {
		const [things, library] = [new Street(file), new Library()];
		yield;
		const models = yield* moulding(things.kinds, library);
		const rows = yield* rowsOf(file, things);
		return new Furniture({ things, rows, library, models }, stream, pass);
	}

	/** A part of the city stands in its place now and furnishes it itself, or it has gone. */
	replace(name: string, there: boolean): void {
		this.things.replace(name, there);
		const { at } = this.lamps;
		this.lampAt.forEach(({ i, y }, k) => {
			at.setY(k, this.things.isThere(i) ? y : AWAY);
		});
		at.needsUpdate = true;
		this.near.again();
	}

	update(frame: Frame): void {
		this.drawn.update(frame);
		this.shine.visible = frame.air.night > 0.02;
		const { eye } = this.stream;
		const { season } = frame.air;
		// Tables are taken in for the winter.
		if (season !== this.season) this.near.again();
		this.season = season;
		if (eye) this.near.follow(eye.x, eye.z);
	}

	private around(x: number, z: number, r: number): Solids {
		const bodies = [...this.things.near(x, z, r, this.season === 'winter')].flatMap((it) =>
			bodyOfThing({ ...it, summer: false }, it.y)
		);
		return new Solids(
			bodies.filter((b) => !isPost(b)) as Exclude<(typeof bodies)[number], { r: number }>[],
			bodies.filter(isPost)
		);
	}

	dispose(): void {
		this.drawn.dispose();
		this.leave();
		this.shine.geometry.dispose();
		(this.shine.material as { dispose(): void }).dispose();
		for (const texture of this.books) texture.dispose();
	}
}

/** What the shader reads of every thing; it lies on the card alone. */
function* rowsOf({ meta, arrays }: StreetFile, street: Street): Generator<void, Float32Array> {
	const high = Math.max(Math.ceil(street.count / THING_ROW), 1);
	const rows = new Float32Array(WIDE * high * 4);
	const { look, extra, whose } = arrays;
	for (let i = 0; i < street.count; i++) {
		const it = street.thing(i);
		const [tint, trim] = meta.looks[look![i]!]!;
		const more = { tint, trim, extra: extra![i]!, summer: !!(whose![i]! & SUMMER) };
		writeRow({ ...it, ...more }, it.y, rows, i);
		if (i % 1000 === 999) yield;
	}
	return rows;
}

/** The lamps alone, with their rows, as whoever makes them shine wants them. */
function shining(lamps: Standing[], rows: Float32Array) {
	const row = (i: number) => rows.subarray(i * PER_THING * 4, (i + 1) * PER_THING * 4);
	const own = new Float32Array(lamps.length * PER_THING * 4);
	const list = lamps.map((it, k) => {
		own.set(row(it.i), k * PER_THING * 4);
		return { ...it, extra: row(it.i)[7]! };
	});
	return { list, rows: own };
}

/** Fetches the furniture and stands it up, in a few steps. */
export async function openStreet(
	{ pass }: Pick<Kit, 'pass'>,
	stream: Stream,
	file: string,
	{ turn, there = [] }: { turn: Turn; there?: Iterable<string> }
): Promise<Furniture> {
	const read = await load<StreetMeta>(file);
	return turn(function* () {
		const all = yield* Furniture.open(read, stream, pass);
		for (const name of there) all.replace(name, true);
		return all;
	});
}
