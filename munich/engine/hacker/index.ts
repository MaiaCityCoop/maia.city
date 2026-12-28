// The Hackerbrücke, the field of tracks under it and the S-Bahn stop at its foot. Nothing here is
// built before the eye comes near; then one piece a frame, so that nobody feels it.
import { type BufferGeometry, Group, type Matrix4, Mesh, type Object3D } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { readLines } from '../lines';
import { Moulds } from '../mould';
import type { Indoors } from '../move/space';
import type { Frame, Part } from '../part';
import type { Kit } from '../parts';
import { sbahn } from '../rail/west';
import { type Solids, solidsInPieces } from '../move/solids';
import { cutAll, hackerMoulds, type Laid } from './bodies';
import { arch, archesAt, saddles } from './bridge/arch';
import { ramps, surface, underside } from './bridge/deck';
import { piers } from './bridge/piers';
import { lamps, panel, panelsAt } from './bridge/railing';
import { banks, type Bed, bedding, field, laid } from './field/bed';
import { beside } from './field/beside';
import { Net } from './field/net';
import { hanging } from './field/overhead';
import { pointsIn } from './field/points';
import { Rails, railShape } from './field/rails';
import { signals } from './field/signals';
import { lay, linesOf, type Track } from './field/tracks';
import { Weeds } from './field/weeds';
import { Overheads } from './field/wires';
import { Form } from './kit/form';
import { many } from './kit/many';
import { type Skin, skin } from './kit/skin';
import { gathered } from './life/folk';
import { Lamps } from './life/lamps';
import { Bottles } from './life/left';
import { mouldTraffic, Traffic } from './life/traffic';
import { MIDDLE } from './plan';
import { Platform } from './platform/build';
import { bareOfHacker, hackerLand, underneath } from './seam';
import { raised } from './station/shell';
import { Trains } from './trains/fleet';
import { services } from './trains/timetable';

/** Metres from the bridge at which it is built, and at which its small things are drawn. */
const [BUILT, CLOSE] = [900, 330];

type Piece = { object: Object3D; update?(frame: Frame, far: number): void; dispose(): void };
/** Metres at which wires, people and what drives are too small to be seen. */
const UPTO = { wires: 620, folk: 520, traffic: 800 } as const;

class Place {
	readonly object = new Group();
	readonly work: Generator<void, void>;
	/** Whether everything stands. */
	done = false;
	private readonly pieces: { piece: Piece; upto: number }[] = [];
	private readonly skin: Skin = skin();
	private readonly land;
	private bed?: Bed;
	/** What stands there, for whoever walks: cut out of the meshes once all of them are built. */
	private readonly bodies: Moulds;
	private own: Solids | null = null;

	/** Where it `comes` and goes, whoever is on the bridge does so by themselves (pieces.ts). */
	constructor(
		private readonly kit: Kit,
		private readonly comes: boolean
	) {
		this.land = bareOfHacker(kit.height);
		this.bodies = new Moulds(this.moulds(), kit.height);
		this.work = this.raise();
	}

	private moulds(laid?: Laid) {
		const { height, baked } = this.kit;
		const drawn = (name: string) =>
			(this.object.getObjectByName(name) as Mesh | undefined)?.geometry;
		return hackerMoulds(height, baked.streets, drawn, laid);
	}

	readonly solids = (): Pick<Solids, 'holds' | 'stands'> | null =>
		this.own ?? this.bodies.indoors.solids?.() ?? null;

	/** Builds all of it, in pieces; whoever walks up to it while it is made gets one a frame. */
	private *raise(): Generator<void, void> {
		const { kit, land } = this;
		const tracks = lay(linesOf(kit.baked.streets), land);
		yield;
		const net = new Net();
		for (const [n, track] of tracks.entries()) {
			net.add(track, n);
			if (n % 12 === 11) yield;
		}
		yield;
		yield* this.lots(tracks);
		const points = yield* pointsIn(tracks);
		yield;
		this.steel(yield* railShape(tracks, points));
		yield;
		yield* this.shapes(tracks, net);
		const hung = yield* hanging(tracks, land);
		yield;
		const over = new Overheads(hung, this.skin.material);
		this.join({
			object: over.object,
			update: (frame, far) => over.update(frame, pixelOf(frame), far < UPTO.wires),
			dispose: () => over.dispose()
		});
		yield;
		this.join(new Weeds(net, land));
		yield;
		yield* this.trains(tracks);
		this.join(new Lamps(kit, () => this.object.visible, land));
		yield;
		if (this.comes) {
			const moulds = this.moulds({ tracks, net, masts: hung.masts });
			this.own = yield* solidsInPieces(yield* cutAll(moulds, kit.height));
		} else yield* this.people();
		this.done = true;
	}

	private *people(): Generator<void, void> {
		const { kit, land } = this;
		this.join(yield* gathered(kit, hackerLand(land), land), UPTO.folk);
		yield;
		this.join(new Bottles());
		yield;
		this.join(new Traffic(yield* mouldTraffic()), UPTO.traffic);
		yield;
	}

	/** Everything of iron, stone and concrete: fine for the near, and once more in plain for afar. */
	private *shapes(tracks: readonly Track[], net: Net): Generator<void, void> {
		const { land } = this;
		yield* this.again('arches', true, (f) => arch(f, true), archesAt());
		yield* this.again('arches from afar', false, (f) => arch(f, false), archesAt());
		yield* this.again('railing', true, panel, panelsAt());
		yield* this.shaped('bridge', true, [saddles, (f) => underside(f, true), lamps]);
		yield* this.shaped('street', true, [
			(f) => surface(f, true),
			(f) => ramps(f, land),
			(f) => piers(f, land, true)
		]);
		yield* this.shaped('everything from afar', false, [
			saddles,
			(f) => underside(f, false),
			(f) => surface(f, false),
			(f) => ramps(f, land),
			(f) => piers(f, land, false),
			(f) => new Platform(land).build(f, false),
			(f) => raised(f, land, false)
		]);
		yield* this.shaped('platform', true, [(f) => new Platform(land).build(f)]);
		yield* this.shaped('bus station', true, [(f) => raised(f, land, true)]);
		yield* this.shaped('signals', true, [(f) => signals(f, tracks, net, land)]);
		yield* this.shaped('beside the tracks', true, [(f) => beside(f, tracks, net, land)]);
	}

	private *trains(tracks: Track[]): Generator<void, void> {
		const { lines } = this.kit.baked;
		const others = services(tracks);
		yield;
		const ways = lines && readLines(lines);
		yield;
		const own = ways ? sbahn(tracks, ways, others) : [];
		yield;
		const trains = new Trains(tracks, [...others, ...own]);
		yield* trains.growing('s-head');
		yield;
		yield* trains.growing('s-middle');
		this.join(trains);
		yield;
	}

	/** `upto` is how far away it is still drawn, for what is small and moves. */
	private join(piece: Piece, upto = Infinity): void {
		this.pieces.push({ piece, upto });
		this.object.add(piece.object);
	}

	/** One mesh of the common mould, for the near only or for the far only, made of several pieces. */
	private *shaped(
		name: string,
		close: boolean,
		pieces: readonly ((f: Form) => void | Generator<void, void>)[]
	): Generator<void, void> {
		const form = new Form();
		for (const make of pieces) {
			const work = make(form);
			if (work) yield* work;
			yield;
		}
		const mesh = new Mesh(form.build(), this.skin.material);
		mesh.name = name;
		mesh.castShadow = mesh.receiveShadow = true;
		mesh.matrixAutoUpdate = false;
		this.seen(mesh, close);
		yield;
	}

	/** One thing of it that stands there many times over. */
	private *again(
		name: string,
		close: boolean,
		make: (f: Form) => void,
		places: readonly Matrix4[]
	): Generator<void, void> {
		const mesh = many(name, make, places, this.skin.material);
		this.seen(mesh, close, () => mesh.dispose());
		yield;
	}

	private seen(mesh: Mesh, close: boolean, more?: () => void): void {
		this.join({
			object: mesh,
			update: (_, far) => {
				mesh.visible = close === far < CLOSE;
			},
			dispose() {
				mesh.geometry.dispose();
				more?.();
			}
		});
	}

	/** The ballast and the beds of the tracks, in one piece. */
	private *lots(tracks: readonly Track[]): Generator<void, void> {
		const bed = bedding();
		this.bed = bed;
		const parts = [yield* field(tracks, this.land)];
		yield;
		parts.push(banks(tracks, this.land));
		yield;
		const mesh = laid(mergeGeometries(parts), bed.material, 'ballast');
		for (const g of parts) g.dispose();
		this.join({
			object: mesh,
			dispose() {
				mesh.geometry.dispose();
				bed.material.dispose();
			}
		});
		yield;
	}

	private steel(shape: BufferGeometry): void {
		const rails = new Rails(shape);
		this.join({
			object: rails.mesh,
			update: (frame) => {
				rails.pixel.value = pixelOf(frame);
			},
			dispose: () => rails.dispose()
		});
	}

	update(frame: Frame, far: number): void {
		// A film that cuts here (dt 0) wants everything at once; whoever walks up gets a piece a frame.
		do if (!this.done) this.work.next();
		while (!frame.dt && !this.done);
		if (this.done && !this.own) this.bodies.near(frame);
		this.skin.lit.value = frame.air.night;
		if (this.bed) {
			const { season } = frame.air;
			this.bed.green.value = {
				...{ spring: [0.9, 0.05], summer: [1, 0.3], autumn: [0.8, 0.75], winter: [0.35, 0.95] }
			}[season] as [number, number];
		}
		for (const { piece, upto } of this.pieces) {
			if (upto < Infinity) piece.object.visible = far < upto;
			if (far < upto) piece.update?.(frame, far);
		}
	}

	dispose(): void {
		for (const { piece } of this.pieces) piece.dispose();
		this.skin.material.dispose();
	}
}

/** Metres one pixel covers for each metre it is away. */
const pixelOf = ({ camera }: Frame): number =>
	(2 * Math.tan((camera.fov * Math.PI) / 360)) / (globalThis.innerHeight || 1080);

/** Where it stands, for the city's list of parts. */
export const HACKER = MIDDLE;

export function* buildHacker(
	kit: Kit
): Generator<void, Part & { indoors: Indoors; ready(): boolean }> {
	const object = new Group();
	object.name = 'Hackerbrücke';
	const comes = !!kit.comes?.has('Hackerbrücke');
	let place: Place | null = null;
	const stands = () => {
		place = new Place(kit, comes);
		object.add(place.object);
		return place;
	};
	// Whoever comes to it in a city that streams finds all of it standing.
	if (comes) yield* stands().work;
	return {
		layer: 'facades',
		object,
		/** For whoever walks: engine/move asks every part for its floors. */
		indoors: { ...underneath(kit.height), solids: () => place?.solids() ?? null },
		/** Whether everything stands; for pictures. */
		ready: () => !!place?.done,
		update(frame) {
			const { x, y, z } = frame.camera.position;
			const far = Math.hypot(x - MIDDLE[0], y, z - MIDDLE[1]);
			if (!place && far < BUILT) stands();
			if (!place) return;
			// The city skips a hidden part for good, so only what is inside it hides.
			place.object.visible = far < BUILT * 1.5;
			if (place.object.visible) place.update(frame, far);
		},
		dispose: () => place?.dispose()
	};
}
