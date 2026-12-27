// Draws everybody on and beside the grass: poses are worked out here for whoever is in the picture
// and laid into one small table; all bodies are one drawing, their shadows a second.
import { type DataTexture, DoubleSide, Group, MeshStandardMaterial, Vector3 } from 'three';
import { ChunkMesh } from '../../../people/chunks';
import { graft, shadowOf } from '../../../people/graft';
import { table } from '../../../people/library';
import { COLOUR, LIGHT, RELIEF, ROUGH, SKIN } from '../../../people/skin';
import { weathered } from '../../../surface';
import { floodlit } from '../../build/flood';
import { BESIDE, beside } from '../beside';
import { HALF, SECOND } from '../clock';
import { dig } from '../groundsman';
import type { Deeds } from '../body/deeds';
import { deeds } from '../body/deeds';
import { Body, clamp, gait } from '../body/gait';
import { Pose, Rig } from '../body/rig';
import type { Steps } from '../body/steps';
import { EVERYBODY, Game, REFEREE } from '../play/game';
import { TUNNEL } from '../play/move';
import type { Tape } from '../play/tape';
import type { Look as Host } from '../../hooks';
import type { Shades } from '../../build/shades';
import { besideLook, Chest, type Grade, type Look, playerLook } from './kit';
import { BODY, FIRST, HEAD, KIT_COLOUR, KIT_HEAD, PAINTED, ROW } from './shirt.glsl';

/** One more than play and watch from the side: the groundsman, on days without a match. */
const GROUNDSMAN = EVERYBODY + BESIDE.length;
const EVERYONE = GROUNDSMAN + 1;
/** Metres up to which the closest, the fine and the plain models are taken. */
const NEAR: readonly number[] = [5, 24, 85];
const MOVES = /^(slide|fall|save|catch)$/;

export class Bodies {
	readonly object = new Group();
	private readonly rows = new Float32Array(EVERYONE * ROW * 4);
	private readonly texture: DataTexture = table(this.rows, ROW, EVERYONE);
	private readonly looks: Look[];
	private readonly body: Body;
	private readonly man: Body;
	private readonly pose = new Pose();
	private readonly rig = new Rig();
	private mesh!: ChunkMesh;
	private shadow!: ChunkMesh;
	private chest = new Chest();
	private kept?: DataTexture;
	private readonly to = new Vector3();
	private readonly ahead = new Vector3();
	/** Seconds at which somebody lay on the grass: how dirty he is. */
	private readonly falls: number[][];
	readonly ball = { x: 0, y: 0.11, z: 0 };

	constructor(
		readonly tape: Tape,
		steps: Steps,
		readonly deeds: Deeds,
		ground: readonly [Tape, Steps]
	) {
		this.body = new Body(tape, steps);
		this.man = new Body(...ground);
		const { players } = new Game(1);
		this.looks = [
			...players.map((p) => playerLook(p.id, p.number)),
			...BESIDE.map((b, i) => besideLook(i, b.team, b.what)),
			besideLook(99, 0, 3)
		];
		this.falls = players.map((p) =>
			tape.acts.filter((a) => a.who === p.id && MOVES.test(a.what)).map((a) => a.at)
		);
		this.looks.forEach((look, i) => this.dress(look, i));
	}

	private dress(look: Look, i: number): void {
		const o = (i * ROW + FIRST + 1) * 4;
		this.rows.set([look.scale, look.seed, look.build, look.head, ...look.colours], o);
	}

	scaleOf(id: number): number {
		return this.looks[id]!.scale;
	}

	/** Makes the clothes; takes about a second of work, given back piece by piece. */
	*sew(): Generator<void> {
		yield* this.chest.fill(this.looks);
		this.kept = this.chest.library.texture();
		const uniforms = { uLibrary: { value: this.kept }, uMatch: { value: this.texture } };
		const g = {
			...{ name: 'players', uniforms, head: HEAD, body: BODY + PAINTED },
			...{ normal: RELIEF, light: LIGHT, clear: 0.05 }
		};
		const cloth = floodlit(
			graft(
				weathered(new MeshStandardMaterial({ roughness: 0.9, side: DoubleSide }), {
					...{ soak: 0.3, film: 0.6, snow: false, head: SKIN + KIT_HEAD, rough: ROUGH },
					colour: COLOUR + KIT_COLOUR
				}),
				g
			)
		);
		this.mesh = new ChunkMesh(cloth, 9000);
		this.mesh.receiveShadow = true;
		this.shadow = new ChunkMesh(cloth, 1200).castOnly(shadowOf(g), 400);
		this.object.add(this.mesh, this.shadow);
	}

	/** Bones of one body into the table. */
	private bones(i: number, second: number, warm: number): void {
		const { pose, rig, rows } = this;
		const { scale, kit, number } = this.looks[i]!;
		const body = i === GROUNDSMAN ? this.man : this.body;
		let lift = 0;
		if (i === GROUNDSMAN) {
			body.set(0, second, scale);
			lift = dig(body, pose);
		} else if (i < EVERYBODY) {
			body.set(i, second, scale);
			gait(body, pose);
			deeds(body, pose, this.deeds);
		} else {
			const who = BESIDE[i - EVERYBODY]!;
			body.stay(i, second, scale, who.x, who.z, who.heading);
			beside(body, pose, who, this.ball, warm);
		}
		rig.solve(pose);
		if (i === GROUNDSMAN) rig.hold(lift);
		const o = i * ROW * 4;
		rig.write(rows, o);
		rows.set([body.at.x, 0, body.at.z, body.heading], o + FIRST * 4);
		const played = clamp((second > HALF ? second - SECOND + HALF : second) / 5400, 0, 1);
		const down = i < EVERYBODY ? this.falls[i]!.filter((at) => at < second - 0.3).length : 0;
		const own = i < REFEREE ? 1 : 0;
		const dirt = own * clamp(down * 0.16 + played * 0.35, 0, 1);
		rows.set([kit + number * 8, body.speed, own * played * 1.1, dirt], o + (FIRST + 4) * 4);
	}

	/** Whether a body two metres high at a place is in the picture. */
	private inPicture(host: Host, x: number, z: number, far: number): boolean {
		const { camera } = host.frame;
		if (far < 3) return true;
		const deep = this.to.set(x - host.eye.x, 1 - host.eye.y, z - host.eye.z).dot(this.ahead);
		if (deep < -1) return false;
		const e = camera.projectionMatrix.elements;
		const wide = Math.hypot(1 / e[0]!, 1 / e[5]!) + 0.05;
		const aside = Math.sqrt(Math.max(far * far - deep * deep, 0));
		return aside < deep * wide + 2.5;
	}

	/** Everybody at a second of the match; `ahead` is where the camera looks. */
	update(host: Host, second: number, shades: Shades, warm: number, ahead: Vector3): void {
		this.ahead.copy(ahead);
		this.mesh.begin();
		this.shadow.begin();
		const here = { x: 0, z: 0, vx: 0, vz: 0, fx: 0, fz: 0 };
		for (let i = 0; i < GROUNDSMAN; i++) {
			const at = i < EVERYBODY ? this.tape.where(i, second, here) : BESIDE[i - EVERYBODY]!;
			// Whoever is in the tunnel is not to be seen.
			if (i < EVERYBODY && at.z > TUNNEL + 0.6) continue;
			this.one(host, i, second, at, shades, warm);
		}
		this.end();
	}
	/** No match: the groundsman alone, at a second of his round. */
	alone(host: Host, second: number, shades: Shades, ahead: Vector3): void {
		this.ahead.copy(ahead);
		this.mesh.begin();
		this.shadow.begin();
		const at = this.man.tape.where(0, second, { x: 0, z: 0, vx: 0, vz: 0, fx: 0, fz: 0 });
		this.one(host, GROUNDSMAN, second, at, shades, 0);
		this.end();
	}

	private one(
		host: Host,
		i: number,
		second: number,
		{ x, z }: { x: number; z: number },
		shades: Shades,
		warm: number
	): void {
		const { eye } = host;
		const far = Math.hypot(x - eye.x, 1 - eye.y, z - eye.z);
		if (i < EVERYBODY) shades.stand(x, z, this.looks[i]!.scale * 1.76, 0.42);
		const seen = this.inPicture(host, x, z, far);
		if (!seen && far > 30) return;
		this.bones(i, second, warm);
		const slack = host.frame.quality === 'low' ? 0.5 : 1;
		const grade = NEAR.reduce((n, d) => n + (far > d * slack ? 1 : 0), 0) as Grade;
		if (seen)
			for (const name of this.looks[i]!.pieces) this.mesh.put(i, this.chest.piece(name, grade));
		if (seen && i === REFEREE && this.deeds.carding(second))
			this.mesh.put(i, this.chest.piece('card', grade));
		if (far < 140) this.shadow.put(i, this.chest.shade);
	}
	private end(): void {
		this.mesh.end();
		this.shadow.end();
		this.texture.needsUpdate = true;
	}

	/** How many triangles are drawn right now. */
	get chunks(): number {
		return this.mesh.used;
	}

	dispose(): void {
		for (const mesh of [this.mesh, this.shadow]) {
			if (!mesh) continue;
			mesh.geometry.dispose();
			mesh.material.dispose();
			mesh.customDepthMaterial?.dispose();
		}
		this.texture.dispose();
		this.kept?.dispose();
	}
}
