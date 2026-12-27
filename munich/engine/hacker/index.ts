// The Hackerbrücke, the field of tracks under it and the S-Bahn stop at its foot. Nothing here is
// built before the eye comes near; then one piece a frame, so that nobody feels it.
import { Group, Mesh, type Object3D } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { readLines } from '../lines';
import { Moulds } from '../mould';
import type { Indoors } from '../move/space';
import type { Frame, Part } from '../part';
import type { Build, Kit } from '../parts';
import { sbahn } from '../rail/west';
import { hackerMoulds } from './bodies';
import { arches } from './bridge/arch';
import { ramps, surface, underside } from './bridge/deck';
import { piers } from './bridge/piers';
import { lamps, railing } from './bridge/railing';
import { banks, type Bed, bedding, field, laid } from './field/bed';
import { beside } from './field/beside';
import { Net } from './field/net';
import { overhead } from './field/overhead';
import { type Points, pointsOf } from './field/points';
import { Rails } from './field/rails';
import { signals } from './field/signals';
import { lay, linesOf, type Track } from './field/tracks';
import { Weeds } from './field/weeds';
import { Overheads } from './field/wires';
import { Form } from './kit/form';
import { type Skin, skin } from './kit/skin';
import { Folk } from './life/folk';
import { Lamps } from './life/lamps';
import { Bottles } from './life/left';
import { Traffic } from './life/traffic';
import { MIDDLE, SPANS } from './plan';
import { Platform } from './platform/build';
import { bareOfHacker, hackerLand, underneath } from './seam';
import { shell } from './station/shell';
import { Trains } from './trains/fleet';
import { services } from './trains/timetable';

/** Metres from the bridge at which it is built, and at which its small things are drawn. */
const [BUILT, CLOSE] = [900, 330];

type Piece = { object: Object3D; update?(frame: Frame, far: number): void; dispose(): void };
/** Metres at which wires, people and what drives are too small to be seen. */
const UPTO = { wires: 620, folk: 520, traffic: 800 } as const;

class Place {
	readonly object = new Group();
	private readonly steps: (() => void)[] = [];
	private readonly pieces: { piece: Piece; upto: number }[] = [];
	private readonly skin: Skin = skin();
	private readonly land;
	private tracks: Track[] = [];
	private net?: Net;
	private points?: Points;
	private bed?: Bed;
	/** What stands there, for whoever walks: cut out of the meshes once all of them are built. */
	readonly bodies: Moulds;

	constructor(kit: Kit) {
		this.land = bareOfHacker(kit.height);
		const drawn = (name: string) =>
			(this.object.getObjectByName(name) as Mesh | undefined)?.geometry;
		this.bodies = new Moulds(hackerMoulds(kit.height, kit.baked.streets, drawn), kit.height);
		let trains: Trains | undefined;
		this.steps.push(
			() => {
				this.tracks = lay(linesOf(kit.baked.streets), this.land);
			},
			() => {
				this.net = new Net(this.tracks);
			},
			() => this.lots(),
			() => {
				this.points = pointsOf(this.tracks);
			},
			() => this.steel(),
			...this.grown('bridge', [
				...Array.from({ length: SPANS }, (_, i) => (f: Form) => arches(f, true, i)),
				(f) => underside(f, true)
			]),
			() =>
				this.shaped('street', true, (f) => {
					surface(f, true);
					ramps(f, this.land);
					piers(f, this.land, true);
				}),
			() =>
				this.shaped('everything from afar', false, (f) => {
					arches(f, false);
					underside(f, false);
					surface(f, false);
					ramps(f, this.land);
					piers(f, this.land, false);
					new Platform(this.land).build(f, false);
					shell(f, this.land, false);
				}),
			...this.grown('railing', [
				...[0, 1, 2].map((third) => (f: Form) => railing(f, true, third)),
				(f) => lamps(f)
			]),
			() => this.shaped('platform', true, (f) => new Platform(this.land).build(f)),
			() => this.shaped('bus station', true, (f) => shell(f, this.land, true)),
			() => this.shaped('signals', true, (f) => signals(f, this.tracks, this.net!, this.land)),
			() =>
				this.shaped('beside the tracks', true, (f) => beside(f, this.tracks, this.net!, this.land)),
			() => {
				const over = new Overheads(overhead(this.tracks, this.land), this.skin.material);
				this.join({
					object: over.object,
					update: (frame, far) => over.update(frame, pixelOf(frame), far < UPTO.wires),
					dispose: () => over.dispose()
				});
			},
			() => this.join(new Weeds(this.net!, this.land)),
			() => {
				const { lines } = kit.baked;
				const others = services(this.tracks);
				const own = lines ? sbahn(this.tracks, readLines(lines), others) : [];
				trains = new Trains(this.tracks, [...others, ...own]);
				trains.grow('s-head');
			},
			() => {
				trains!.grow('s-middle');
				this.join(trains!);
			},
			() => this.join(new Folk(kit.renderer, hackerLand(this.land), this.land), UPTO.folk),
			() => this.join(new Bottles()),
			() => this.join(new Traffic(), UPTO.traffic),
			() => this.join(new Lamps(kit, () => this.object.visible, this.land))
		);
	}

	/** `upto` is how far away it is still drawn, for what is small and moves. */
	private join(piece: Piece, upto = Infinity): void {
		this.pieces.push({ piece, upto });
		this.object.add(piece.object);
	}

	/** A mesh for the near that is too large for one frame: one step for each piece of it. */
	private grown(name: string, pieces: ((f: Form) => void)[]): (() => void)[] {
		const form = new Form();
		return [
			...pieces.map((make) => () => make(form)),
			() => this.shaped(name, true, () => {}, form)
		];
	}

	/** One mesh of the common mould, for the near only or for the far only. */
	private shaped(name: string, close: boolean, make: (f: Form) => void, form = new Form()): void {
		make(form);
		const mesh = new Mesh(form.build(), this.skin.material);
		mesh.name = name;
		mesh.castShadow = mesh.receiveShadow = true;
		mesh.matrixAutoUpdate = false;
		this.join({
			object: mesh,
			update: (_, far) => {
				mesh.visible = close === far < CLOSE;
			},
			dispose: () => mesh.geometry.dispose()
		});
	}

	/** The ballast and the beds of the tracks, in one piece. */
	private lots(): void {
		const bed = bedding();
		this.bed = bed;
		const parts = [field(this.tracks, this.land), banks(this.tracks, this.land)];
		const mesh = laid(mergeGeometries(parts), bed.material, 'ballast');
		for (const g of parts) g.dispose();
		this.join({
			object: mesh,
			dispose() {
				mesh.geometry.dispose();
				bed.material.dispose();
			}
		});
	}

	private steel(): void {
		const rails = new Rails(this.tracks, this.points);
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
		do this.steps.shift()?.();
		while (!frame.dt && this.steps.length);
		if (this.done) this.bodies.near(frame);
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

	get done(): boolean {
		return !this.steps.length;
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

export const buildHacker: Build = (kit): Part & { indoors: Indoors; ready(): boolean } => {
	const object = new Group();
	object.name = 'Hackerbrücke';
	let place: Place | null = null;
	return {
		layer: 'facades',
		object,
		/** For whoever walks: engine/move asks every part for its floors. */
		indoors: { ...underneath(kit.height), solids: () => place?.bodies.indoors.solids?.() ?? null },
		/** Whether everything stands; for pictures. */
		ready: () => !!place?.done,
		update(frame) {
			const { x, y, z } = frame.camera.position;
			const far = Math.hypot(x - MIDDLE[0], y, z - MIDDLE[1]);
			if (!place && far < BUILT) {
				place = new Place(kit);
				object.add(place.object);
			}
			if (!place) return;
			// The city skips a hidden part for good, so only what is inside it hides.
			place.object.visible = far < BUILT * 1.5;
			if (place.object.visible) place.update(frame, far);
		},
		dispose: () => place?.dispose()
	};
};
