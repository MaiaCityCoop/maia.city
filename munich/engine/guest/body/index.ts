// The body of the one who looks, as a part of the city. Whoever moves the walker fills in `doing`
// once a frame; everything else follows. One skin in one call, a plain one for its shadow, and
// either one's faint image in glass and water or the breath in the cold.
import { glow } from '../../wiesn/visit/tab';
import { Group, Matrix4, type SkinnedMesh, Vector2, type WebGLRenderer } from 'three';
import { carry } from '../../render/carry';
import { pause } from '../../render/queue';
import type { Frame, Part } from '../../part';
import type { Traveller } from '../travel';
import { trunk } from './bones';
import { Breath } from './breath';
import { type Outfit, outfitFor, sameOutfit } from './cloth/outfit';
import type { DoingNow } from './doing';
import type { Figure } from './figure';
import { type Around, Follow } from './follow';
import { BodyMesh, shadeOf } from './mesh';
import { Mirror, type Pane } from './mirror';
import { drawCloth, drawSkin, type Sheet } from './paint/sheet';
import { eyeOf, type Self, selfOf } from './self';
import { buildShape, type Shape, shaping } from './shape';
import { type Body, bodyOf } from './somebody';

/** Months in which one sees one's breath, by how cold their mornings are. */
const COLD = { winter: 1, autumn: 0.35, spring: 0.2, summer: 0 } as const;
/** What the body has to know of a frame. */
type Seen = Pick<Frame, 'dt' | 'camera' | 'air'>;
const head = new Matrix4();
const wind = new Vector2();

/** A guest for whoever has a picture to keep moving meanwhile: made in pieces. */
export function* dressing(renderer: WebGLRenderer): Generator<void, Guest> {
	const outfit = outfitFor('summer', 'clear');
	const shape = yield* pause(yield* shaping(outfit));
	return new Guest(renderer, selfOf('guest'), outfit, shape);
}

export class Guest implements Part {
	readonly layer = 'people' as const;
	/** Far shadow maps leave out whatever is called like this: a body is too small for them. */
	readonly object = Object.assign(new Group(), { name: 'people' });
	readonly own = new Follow();
	readonly doing: DoingNow = this.own.doing;
	/**
	 * Glass or water close by in which one could see oneself. The panes of trams, buses and trains
	 * do that on their own: move/room/light.glsl.ts and under/mirror.glsl.ts.
	 */
	pane: Pane | null = null;
	self: Self;
	private outfit: Outfit;
	/** What was chosen instead of what the weather asks for. */
	private chosen: Outfit | null = null;
	private readonly body: BodyMesh;
	private readonly shade: SkinnedMesh;
	private readonly mirror: Mirror;
	private readonly breath = new Breath();
	private sheet: Sheet;
	private readonly cloth: ReturnType<typeof drawCloth>;

	constructor(
		private readonly renderer: WebGLRenderer,
		self: Self = selfOf('guest'),
		outfit: Outfit = outfitFor('summer', 'clear'),
		shape: Shape = buildShape(outfit)
	) {
		this.self = self;
		this.outfit = outfit;
		this.body = new BodyMesh(shape.body);
		this.shade = shadeOf(this.body, shape.plain);
		this.mirror = new Mirror(shape.plain, this.body.skeleton, this.body.inks);
		this.cloth = drawCloth(renderer, 512 * carry.painted);
		this.body.inks.tCloth.value = this.cloth.texture;
		this.sheet = this.paint(shape);
		this.body.dress(self, outfit);
		this.object.add(this.body.mesh, this.shade, this.mirror.mesh, this.breath.mesh);
	}

	private get scale(): number {
		return this.self.tall / 1.8;
	}
	get state(): Body {
		return this.own.state;
	}
	/** Metres from the floor to the eyes of this body. */
	get eye(): number {
		return eyeOf(this.self);
	}
	/** Triangles of everything that may be drawn. */
	get triangles(): number {
		return (this.body.mesh.geometry.index!.count + this.shade.geometry.index!.count) / 3;
	}

	private paint(shape: Shape): Sheet {
		const { age, freckles } = this.self;
		const old = Math.min(Math.max((age - 18) / 60, 0), 1);
		const skin = { veins: 0.36 + 0.95 * old, folds: 0.8 + 0.55 * old, freckles };
		const sheet = drawSkin(this.renderer, shape.hand, shape.brush, skin, carry.painted);
		this.body.inks.tRelief.value = sheet.relief;
		this.body.inks.tTone.value = sheet.tone;
		return sheet;
	}

	/** Another person, or other clothes; null lets the weather choose them again. */
	become(self: Self, outfit: Outfit | null = this.chosen): void {
		this.self = self;
		this.chosen = outfit;
		this.wear(outfit ?? this.outfit, true);
	}

	private wear(outfit: Outfit, repaint = false): void {
		const cut = !sameOutfit(outfit, this.outfit);
		this.outfit = outfit;
		if (cut || repaint) {
			const shape = buildShape(outfit);
			this.body.mesh.geometry.dispose();
			this.shade.geometry.dispose();
			this.body.mesh.geometry = shape.body;
			this.shade.geometry = this.mirror.mesh.geometry = shape.plain;
			shape.plain.setDrawRange(0, -1);
			this.sheet.dispose();
			this.sheet = this.paint(shape);
		}
		this.body.dress(this.self, outfit);
	}

	/**
	 * The one line for whoever moves the walker: called after their step and before the camera is
	 * placed. It lets the head lean and glance, which changes `t.m.cam`, and moves the body along.
	 */
	follow(t: Traveller, time: number, dt: number, town: Around): void {
		const { own } = this;
		own.scale = this.scale;
		const figure = own.step(t, time, dt, town);
		this.object.visible = !!figure;
		if (!figure) return;
		this.pose(figure);
	}

	/** Moves the body on by `dt` to what it does now. */
	move(dt: number): void {
		this.pose(bodyOf(this.state, this.doing, dt, this.scale));
	}

	/** A pose as it is, for whoever only wants to look at one. */
	pose(figure: Figure): void {
		this.body.pose(figure);
		for (const mesh of [this.body.mesh, this.shade]) {
			mesh.matrix.copy(this.state.world);
			mesh.matrixWorldNeedsUpdate = true;
		}
	}

	show(frame: Seen): void {
		this.body.inks.uRoof.value = glow.now ? 2 + glow.now : this.doing.roof;
		const { season, weather, hour, wet, snow } = frame.air;
		// Nobody changes on a bench or in a tram.
		if (!this.chosen && !this.doing.on) {
			const next = outfitFor(season, weather, hour);
			if (!sameOutfit(next, this.outfit)) this.wear(next);
		}
		const cold = COLD[season] * (hour < 9 || hour > 19 || season === 'winter' ? 1 : 0.2);
		head.multiplyMatrices(this.state.world, this.body.bones.list[trunk('head')]!);
		wind.set(...frame.air.windTo).multiplyScalar(this.doing.on ? 0 : frame.air.wind);
		const speed = Math.hypot(this.doing.goLeft, this.doing.goAhead);
		// Light on a small cloud, at the brightness the picture is developed for.
		const bright = 0.42 / Math.max(this.renderer.toneMappingExposure, 1e-3);
		this.breath.update(
			Math.max(cold, snow > 0.5 ? 1 : 0, this.doing.cold),
			head,
			speed,
			wind,
			bright,
			frame.dt
		);
		const pool = wet > 0.35 && !this.doing.on ? this.puddle(frame) : null;
		if (this.mirror.show(this.pane ?? pool, this.state.world, frame.camera))
			this.breath.mesh.visible = false;
	}

	private readonly wetAt: [number, number, number] = [0, 0, 0];
	private readonly water: Pane = {
		...{ at: this.wetAt, out: [0, 1, 0], wide: 3.2, high: 0, water: true }
	};
	private puddle({ camera }: Seen): Pane {
		const { x, y, z } = camera.position;
		this.wetAt[0] = x;
		this.wetAt[1] = Math.min(this.state.feet[0].up, y - 1) + 0.002;
		this.wetAt[2] = z;
		return this.water;
	}

	/** The picture of a frame; the body itself was moved by `follow`, or by `move`. */
	update(frame: Seen): void {
		if (this.object.visible) this.show(frame);
	}

	dispose(): void {
		this.sheet.dispose();
		this.cloth.dispose();
		this.body.skeleton.dispose();
		for (const { geometry, material } of [
			this.body.mesh,
			this.shade,
			this.mirror.mesh,
			this.breath.mesh
		]) {
			geometry.dispose();
			(Array.isArray(material) ? material : [material]).forEach((m) => {
				m.dispose();
			});
		}
	}
}
