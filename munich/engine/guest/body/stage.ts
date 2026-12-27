// The body with nothing of the city around it: the real sun, sky and picture steps, a floor, and
// the few things hands reach for. The page behind film/guest.ts.
import {
	ACESFilmicToneMapping,
	Euler,
	PCFShadowMap,
	PerspectiveCamera,
	Scene,
	SRGBColorSpace,
	Vector3,
	WebGLRenderer
} from 'three';
import type { World } from '../../../film/types';
import { airFor } from '../../air';
import type { Frame, Part, Quality } from '../../part';
import type { Kit } from '../../parts';
import { type Pass, Pipeline } from '../../render/pipeline';
import { buildSky } from '../../sky';
import { Light } from '../../sky/light';
import { DAY, sunAt } from '../../sun';
import { share } from '../../surface';
import { outfitFor } from './cloth/outfit';
import { type Doing, newDoing } from './doing';
import { newFigure } from './figure';
import { HOLDS, type HoldName } from './hand/holds';
import { type Scene as Moment, SCENES, type SceneName } from './scenes';
import { type Self, selfOf } from './self';
import { Guest } from '.';
import { newBody } from './somebody';
import { Props } from './props';

const WHO = selfOf('stage', { tall: 1.8, brown: 0.12, polish: 0, age: 34 });

type V3 = readonly [number, number, number];
/** One picture: where from, what at, and what the body does. */
export type Shot = {
	/** Left out: from the body's own eyes. */
	eye?: V3;
	look?: V3;
	fov: number;
	world: World;
	/** What happens, up to which second of it, and how far the head is turned: right and up. */
	scene?: SceneName;
	second?: number;
	head?: readonly [number, number];
	/** Degrees the whole scene is turned clockwise; the things around stay where they are. */
	turned?: number;
	self?: Partial<Self>;
	/** A hand alone, held in front of the camera. */
	hold?: HoldName;
	turn?: V3;
	quality?: Quality;
};

export class GuestStage {
	readonly scene = new Scene();
	readonly camera = new PerspectiveCamera(50, 16 / 9, 0.05, 9000);
	readonly renderer: WebGLRenderer;
	private readonly light: Light;
	private readonly pipeline: Pipeline;
	private readonly props = new Props();
	private parts: Part[] = [];
	private guest!: Guest;
	private readonly at = new Vector3();

	constructor(canvas: HTMLCanvasElement) {
		this.renderer = new WebGLRenderer({ canvas, antialias: true });
		this.renderer.shadowMap.enabled = true;
		this.renderer.shadowMap.type = PCFShadowMap;
		this.renderer.toneMapping = ACESFilmicToneMapping;
		this.renderer.outputColorSpace = SRGBColorSpace;
		this.light = new Light(this.scene);
		this.pipeline = new Pipeline(this.renderer, this.scene, this.camera);
	}

	open(width: number, height: number): Record<string, number> {
		const { scene, renderer } = this;
		this.camera.aspect = width / height;
		this.pipeline.size(width, height, 1);
		const took: Record<string, number> = {};
		const timed = <T>(name: string, work: () => T): T => {
			const start = performance.now();
			const done = work();
			took[name] = Math.round(performance.now() - start);
			return done;
		};
		const pass = (p: Pass) => this.pipeline.join(p);
		const kit = { scene, renderer, pass, height: () => 0 };
		const sky = timed('sky', () => buildSky(kit as unknown as Kit));
		this.parts = [sky];
		scene.add(sky.object, this.props.group);
		this.guest = timed('guest', () => new Guest(renderer, WHO));
		scene.add(this.guest.object);
		took.triangles = this.guest.triangles;
		return took;
	}

	look(shot: Shot) {
		const { camera, light, renderer, at } = this;
		camera.fov = shot.fov;
		camera.updateProjectionMatrix();
		this.pose(shot);
		const { hour, season, weather } = shot.world;
		const air = airFor(season, weather, hour, sunAt(DAY[season], hour));
		light.set(air);
		light.follow(camera, at);
		renderer.toneMappingExposure = light.exposure;
		const start = performance.now();
		if (shot.scene) this.breathes(air, shot.second ?? 2);
		// The first picture only fills what later ones lean on: the sky's light, the shadows.
		for (let i = 1; i >= 0; i--) this.draw(5 - i / 30, i ? 0 : 1 / 30, air, shot.quality ?? 'high');
		renderer.getContext().finish();
		const { render } = renderer.info;
		return {
			calls: render.calls,
			triangles: render.triangles,
			ms: Math.round(performance.now() - start)
		};
	}

	private pose(shot: Shot): void {
		const { camera, at } = this;
		const scene: Moment = SCENES[shot.scene ?? 'stand'];
		this.props.show(scene.props, scene.lamp);
		const { season, weather, hour } = shot.world;
		this.guest.become({ ...WHO, ...shot.self }, outfitFor(season, weather, hour));
		if (shot.hold) this.holds(shot.hold, shot.turn ?? [0, 0, 0]);
		else this.does(shot);
		if (!shot.eye) return;
		camera.position.set(...shot.eye);
		camera.lookAt(at.set(...shot.look!));
	}

	/** One hand in the air before the camera. */
	private holds(hold: HoldName, [x, y, z]: V3): void {
		const figure = newFigure();
		const arm = figure.arms[0];
		arm.at.set(0.2, 1.4, -0.35);
		const e = new Vector3(x, y, z).multiplyScalar(Math.PI / 180);
		arm.turn.setFromEuler(new Euler(e.x, e.y, e.z, 'YXZ'));
		arm.fingers.set(HOLDS[hold]);
		this.guest.pose(figure);
	}

	/** Lets a scene run to its second and looks out of its eyes. */
	private does({ scene = 'stand', second = 2, head = [0, 0], turned = 0 }: Shot): void {
		const { camera, at, guest } = this;
		const { pane }: Moment = SCENES[scene];
		guest.pane = pane ?? null;
		guest.own.state = newBody();
		const doing = Object.assign(guest.doing, newDoing());
		const steps = Math.round(second * 60);
		for (let i = 0; i <= steps; i++) {
			const { eye } = doing;
			SCENES[scene].at(doing, i / 60);
			const k = Math.min(i / Math.max(steps - 30, 1), 1);
			eye.yaw = (head[0] * k * Math.PI) / 180;
			eye.pitch = (head[1] * k * Math.PI) / 180;
			if (turned) turns(doing, (turned * Math.PI) / 180);
			guest.move(1 / 60);
		}
		this.props.row(doing.hands, scene === 'oars');
		const { x, y, z, yaw, pitch, roll } = doing.eye;
		camera.position.set(x, y, z);
		camera.quaternion.setFromEuler(new Euler(pitch, -yaw, -roll, 'YXZ'));
		at.set(0, 0, -2).applyQuaternion(camera.quaternion).add(camera.position);
	}

	/** Breath has to be on its way before there is something to see. */
	private breathes(air: Frame['air'], seconds: number): void {
		const { camera, light, at, guest } = this;
		for (let i = 0; i < seconds * 30; i++)
			guest.show({
				...{ dt: 1 / 30, time: i / 30, camera, look: at, above: 1.7 },
				...{ sun: light.now, air, quality: 'high' }
			});
	}

	private draw(time: number, dt: number, air: Frame['air'], quality: Quality) {
		const { camera, light, at } = this;
		const frame: Frame = {
			...{ dt, time, camera, look: at, above: camera.position.y, sun: light.now, air, quality }
		};
		share(frame);
		for (const part of this.parts) part.update(frame);
		this.guest.show(frame);
		this.pipeline.render(frame);
	}
}

/** The floor and the eye on it, turned about the middle of the stage. */
function turns({ floor, eye }: Doing, a: number): void {
	const [sin, cos, { x, z }] = [Math.sin(a), Math.cos(a), eye];
	Object.assign(floor, { fx: sin, fz: -cos });
	eye.x = x * cos - z * sin;
	eye.z = z * cos + x * sin;
	eye.yaw += a;
}

const canvas = document.querySelector('canvas');
if (canvas) (globalThis as unknown as { guest: GuestStage }).guest = new GuestStage(canvas);
