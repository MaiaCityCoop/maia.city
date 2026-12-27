// Other people in the river on a warm afternoon: some stand in it up to the knees, some lie on
// their backs and let it take them along, some swim. Grown one body a frame when the eye comes to
// the water, two draw calls together, and only the nearest are ever there.
import { Group } from 'three';
import type { Air } from '../../../part';
import { newBones, type Pose, POSE, solve } from '../../../play/surf/body/skeleton';
import { Figures } from '../../../play/surf/look/figures';
import { ROW } from '../../../play/surf/look/shader';
import { stageAt } from '../../../play/surf/scene/motion';
import { still, waterAt } from '../../../water/surface';
import type { Waters } from '../waters';
import { BUILDS, bather, type Model, POSES } from './bodies';
import { driftAt, type Site, siteIn, SQUARE } from './sites';

/** So many at most, how far off they are seen, and metres one goes before they are chosen anew. */
const MOST = 14;
const SEEN = 150;
const MOVES = 30;
/** From higher up nobody is seen in the water, in metres of the city's own height. */
const HIGH = 90;
/** Which body may do what: standing ones wade, the lying one drifts and swims. */
const ROWS = { stand: [0, 1, 3], lie: [2, 1, 0] } as const;

const SKINS = [0xd3a184, 0xc58f6e, 0xe0b294, 0x8a5a3e, 0xb57f5c, 0xd9aa8c];
const HAIRS = [0x3b2718, 0x15110e, 0x7a5a34, 0x5a4028, 0xa9865a, 0x6b6660];
const SUITS = [0x1c2b48, 0x7c1f24, 0x1f4b45, 0x202226, 0x2f5f8c, 0x8a5b22];

const here = still();
const place = { x: 0, z: 0, yaw: 0, share: 0 };
const bones = newBones();
const stage = new Float64Array(12);
const pose = new Float64Array(POSE) as Pose;

type Bather = { site: Site; row: number };

export class Others {
	readonly object = new Group();
	private readonly models: Model[] = [];
	private figures: Figures | null = null;
	private readonly from = { x: Number.NaN, z: Number.NaN };
	private bathers: Bather[] = [];

	constructor(private readonly waters: Waters) {
		this.object.name = 'bathers';
	}

	/** Whether anybody goes into the river in this air: warm, dry, and by day. */
	private static warm({ season, weather, hour }: Air): boolean {
		return (
			season === 'summer' && weather !== 'storm' && weather !== 'rain' && hour > 10 && hour < 20.5
		);
	}

	update(eye: { x: number; y: number; z: number }, time: number, air: Air): void {
		const warm = Others.warm(air);
		this.object.visible = false;
		if (!warm || eye.y > HIGH) return;
		if (!(Math.hypot(eye.x - this.from.x, eye.z - this.from.z) < MOVES)) this.choose(eye.x, eye.z);
		if (!this.bathers.length) return;
		if (this.models.length < BUILDS.length) {
			const i = this.models.length;
			this.models.push(bather(BUILDS[i]!, i + 300));
			return;
		}
		if (!this.figures) this.gathers();
		this.object.visible = true;
		const f = this.figures!;
		for (let row = 0; row < MOST; row++) f.show(row, -1);
		for (const b of this.bathers) this.moves(b, eye, time);
		f.done();
	}

	private gathers(): void {
		const list = Array.from({ length: MOST }, (_, i) => this.models[i % BUILDS.length]!);
		this.figures = new Figures(list);
		for (let row = 0; row < MOST; row++) {
			const f = this.figures;
			const pick = (from: readonly number[], salt: number) => from[(row * 5 + salt) % from.length]!;
			f.set(row, ROW.skin, pick(SKINS, 1), row % 4 ? 0.1 : 0.5);
			// Everybody here has been under.
			f.set(row, ROW.hair, pick(HAIRS, 2), 0.9);
			f.set(row, ROW.suit, 0x202226, 0.9);
			f.set(row, ROW.panel, 0x202226, 0.1);
			f.set(row, ROW.top, pick(SUITS, 3), 0);
			f.set(row, ROW.bottom, pick(SUITS, 4), 0);
			f.set(row, ROW.cap, 0x222222, 0);
			f.set(row, ROW.state, [(row * 0.37) % 1, (row * 0.71) % 1, 0], 0.95);
		}
		this.object.add(this.figures.object);
	}

	/** Who is near enough now; each keeps a body as long as they are. */
	private choose(x: number, z: number): void {
		Object.assign(this.from, { x, z });
		const [c, r] = [Math.floor(x / SQUARE), Math.floor(z / SQUARE)];
		const reach = Math.ceil(SEEN / SQUARE);
		const sites: { site: Site; far: number }[] = [];
		for (let j = -reach; j <= reach; j++)
			for (let i = -reach; i <= reach; i++) {
				const site = siteIn(this.waters, c + i, r + j);
				if (site) sites.push({ site, far: Math.hypot(site.x - x, site.z - z) });
			}
		sites.sort((a, b) => a.far - b.far);
		const taken = new Set<number>();
		this.bathers = [];
		for (const { site } of sites) {
			const lies = site.path !== null;
			const builds: readonly number[] = lies ? ROWS.lie : ROWS.stand;
			let row = -1;
			for (let k = 0; k < MOST && row < 0; k++) {
				const i = (k + site.seed) % MOST;
				if (!taken.has(i) && builds.includes(i % BUILDS.length)) row = i;
			}
			if (row < 0) continue;
			taken.add(row);
			this.bathers.push({ site, row });
		}
	}

	private moves(
		{ site, row }: Bather,
		eye: { x: number; y: number; z: number },
		time: number
	): void {
		const f = this.figures!;
		const { seed } = site;
		const sway = (rate: number, salt: number) => Math.sin(time * rate + seed * salt);
		Object.assign(place, { x: site.x, z: site.z, yaw: site.turn, share: 0.5 });
		if (site.path) driftAt(site, time, place);
		const far = Math.hypot(place.x - eye.x, place.z - eye.z);
		if (far > SEEN || far < 1.1) return;
		const w = waterAt(place.x, place.z, time, here);
		if (!w) return;
		// At the ends of a drift one is still, or already, under water.
		const ends = Math.min(place.share, 1 - place.share) * 40;
		let { yaw } = place;
		let y = w.level - w.depth;
		if (site.kind === 'swims') {
			const k = Math.max(Math.sin(time * 2.9 + seed), 0) ** 0.7;
			mix(POSES.swims, POSES.pulls, k);
			y = w.level - 0.17 + 0.05 * k;
			yaw += 0.35 * sway(0.11, 1.3);
		} else if (site.kind === 'drifts') {
			mix(POSES.drifts, POSES.drifts, 0);
			for (const o of [12, 18]) {
				pose[o]! += 0.09 * sway(1.7, 0.7 + o);
				pose[o + 1]! += 0.05 * sway(2.1, 1.1 + o);
			}
			y = w.level - 0.13 + 0.015 * sway(1.1, 0.3);
			yaw += 0.8 * sway(0.07, 2.1);
		} else {
			mix(
				site.kind === 'wades' ? POSES.wades : POSES.stands,
				POSES.wades,
				0.15 + 0.15 * sway(0.4, 1)
			);
			pose[9]! += 0.6 * sway(0.23, 1.7);
			yaw += 0.25 * sway(0.13, 0.9);
		}
		if (ends < 1) y -= (1 - ends) * 0.6;
		solve(pose, bones);
		f.pose(row, bones, stageAt(stage, place.x, y, place.z, yaw, 0.95 + (seed % 9) * 0.012));
		f.show(row, far < 5 ? 0 : far < 22 ? 1 : 2);
	}

	dispose(): void {
		this.figures?.dispose();
	}
}

function mix(a: Pose, b: Pose, t: number): void {
	for (let i = 0; i < POSE; i++) pose[i] = a[i]! + (b[i]! - a[i]!) * t;
}
