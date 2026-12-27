// The building itself, raised piece by piece: ground, rows, walls, roofs, seats, everything that
// stands around, and the board. All that is solid is one mesh, all wire another; from outside the
// neighbourhood a plain copy of the big shapes takes their place.
import { Group, Mesh, MeshStandardMaterial, type WebGLRenderer } from 'three';
import { weathered } from '../../surface';
import type { Look, Score } from '../hooks';
import { looks } from '../plan/frame';
import { watched } from '../plan/guard';
import { crest, standOf } from '../plan/places';
import { at } from '../plan/edge';
import { STANDS } from '../plan/stands';
import { ROOFS } from '../plan/things';
import { walls } from '../plan/walk';
import { Board, cabin, wallClock } from './board';
import { clutter } from './clutter';
import { faceWall } from './frontage';
import { fences, goals } from './fences';
import { flanks } from './flank';
import { floodlit } from './flood';
import { fins } from './fins';
import { matchday } from './guard';
import { Form, type V3 } from './form';
import { Glow } from './glow';
import { Ground } from './ground';
import { masts } from './masts';
import { benches, boards, cornerFlags, tunnel } from './pitchside';
import { printed } from './print';
import { gallery, roof } from './roofs';
import { everySeat, seatShared, Seats, strips } from './seats';
import { backs, mouths, names, rails, ribs } from './shell';
import { nets, print, shells, solid, veil } from './skin';
import { rows, walk } from './steps';
import { flags, outer, street } from './street';

/** What the match tells the building. */
export type Told = { score: Score; full: number; nets: readonly [number, number] };

/** Metres at which the plain copy takes over, and up to which wire is worth drawing. */
const [PLAIN, WIRE] = [330, 260];

/** Poles along the eastern wall and on the crest of the west curve. */
function poles(): { low: V3[]; high: V3[] } {
	const west = standOf('west');
	const crown = [46, 58, 70, 91, 103, 112].map((s): V3 => {
		const { d, y } = crest(west, s);
		const p = at(west.edge, s, d + 0.1);
		const [lx, lz] = looks(p.face);
		return [p.x - lx * 0.35, y - 1, p.z - lz * 0.35];
	});
	return { low: [-46, -12, 14, 40].map((z): V3 => [84.6, 0, z]), high: crown };
}

export class Building {
	readonly object = new Group();
	private readonly ground = new Ground();
	private readonly solid = solid();
	private readonly veil = veil();
	private readonly meshes: Mesh[] = [];
	private readonly glow = new Glow();
	private board?: Board;
	private seats?: Seats;
	private skins: MeshStandardMaterial[] = [];

	constructor(readonly renderer: WebGLRenderer) {
		this.object.name = 'building';
		this.object.add(this.ground.mesh, this.glow.mesh);
	}

	*raise(): Generator<unknown> {
		print.uPrint.value = printed();
		yield;
		yield* this.plain();
		const f = new Form();
		const wire = new Form();
		yield* this.concrete(f);
		for (const r of ROOFS) yield* roof(f, r);
		gallery(f);
		fins(f);
		yield;
		masts(f, false);
		yield;
		fences(wire, f);
		yield;
		goals(wire, f);
		boards(f);
		benches(f, wire);
		yield;
		cornerFlags(f);
		tunnel(f);
		cabin(f);
		yield;
		yield* street(f);
		yield;
		clutter(f);
		yield;
		const { low, high } = poles();
		flags(f, low, 9);
		flags(f, high, 5.5);
		yield;
		this.join('stadium', f);
		yield;
		this.join('wire', wire, this.veil);
		yield;
		yield* matchday(f);
		this.join('matchday', f);
		yield;
		this.skins = [shells(true), shells(false)];
		const list = yield* everySeat();
		this.seats = new Seats(list, this.skins[0]!, this.skins[1]!);
		this.object.add(this.seats.near, this.seats.wide);
		this.board = new Board(floodlit(weathered(new MeshStandardMaterial({ roughness: 0.6 }))));
		this.object.add(this.board.mesh);
		yield;
	}

	private *concrete(f: Form): Generator<unknown> {
		for (const stand of STANDS) {
			walk(f, stand);
			yield;
			for (let row = 0; row < stand.rows; row += 6) {
				rows(f, stand, row, row + 6);
				yield;
			}
			rails(f, stand);
			yield;
		}
		backs(f);
		yield;
		ribs(f);
		yield;
		mouths(f);
		yield;
		names(f);
		flanks(f);
		yield;
	}

	/** One small shape for whoever looks from far away. */
	private *plain(): Generator<unknown> {
		const f = new Form();
		for (const stand of STANDS)
			for (let row = 0; row < stand.rows; row += 6) {
				rows(f, stand, row, row + 6);
				yield;
			}
		walls();
		yield;
		backs(f);
		yield;
		outer(f);
		faceWall(f);
		strips(f);
		yield;
		for (const r of ROOFS) yield* roof(f, r);
		fins(f);
		masts(f, true);
		cabin(f);
		this.join('stadium from afar', f);
		yield;
	}

	private join(name: string, f: Form, material = this.solid): Mesh {
		const mesh = new Mesh(f.build(), material);
		mesh.name = name;
		mesh.castShadow = mesh.receiveShadow = material === this.solid;
		mesh.matrixAutoUpdate = false;
		if (material === this.veil) mesh.renderOrder = 3;
		this.meshes.push(mesh);
		this.object.add(mesh);
		return mesh;
	}

	update(look: Look, told: Told): void {
		const { frame, far, eye } = look;
		this.ground.update(look);
		this.glow.update(look);
		seatShared.uFull.value = told.full;
		nets.uNets.value.set(...told.nets);
		const [plain, all, wire, matchday] = this.meshes;
		// Until everything stands the plain shape stands for it.
		const near = far < PLAIN && !!this.board;
		if (plain) plain.visible = !near;
		if (all) all.visible = near;
		if (wire) wire.visible = near && far < WIRE;
		if (matchday) matchday.visible = near && far < WIRE && watched(look.hour, frame.time);
		if (!this.seats || !this.board) return;
		this.seats.wide.visible = near;
		if (near)
			this.seats.see(eye, frame.quality === 'low' ? 0.5 : frame.quality === 'medium' ? 0.8 : 1);
		else this.seats.near.visible = false;
		this.board.mesh.visible = near;
		if (near) this.board.show(told.score, wallClock(look.hour, frame.time), frame.air.night);
	}

	dispose(): void {
		this.ground.dispose();
		this.glow.dispose();
		this.seats?.dispose();
		this.board?.dispose();
		for (const m of this.meshes) m.geometry.dispose();
		for (const m of [this.solid, this.veil, ...this.skins]) m.dispose();
		print.uPrint.value?.dispose();
	}
}
