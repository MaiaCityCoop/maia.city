// A stand-in for the city: a square, streets of boxes, two towers, one parked car. It opens in a
// second, so that fingers, buttons and the lie of the screen can be tried without the real one.
import {
	BoxGeometry,
	CanvasTexture,
	Color,
	DirectionalLight,
	Fog,
	HemisphereLight,
	Mesh,
	MeshLambertMaterial,
	PerspectiveCamera,
	PlaneGeometry,
	RepeatWrapping,
	Scene,
	Vector3,
	WebGLRenderer
} from 'three';
import { Walls } from '../../city/outlines';
import { airFor } from '../../engine/air';
import type { City } from '../../engine/city';
import type { Street } from '../../engine/move/street';
import { boxIn, type Stand } from '../../engine/move/yard';
import { DAY, sunAt } from '../../engine/sun';
import type { Pose } from '../path';
import { houses } from './houses';

/** Paving with a line every ten metres and a dot in the middle, to see what a finger holds. */
function paving(): MeshLambertMaterial {
	const canvas = Object.assign(document.createElement('canvas'), { width: 64, height: 64 });
	const pen = canvas.getContext('2d')!;
	pen.fillStyle = '#b9b2a4';
	pen.fillRect(0, 0, 64, 64);
	pen.strokeStyle = '#857e70';
	pen.strokeRect(0, 0, 64, 64);
	pen.fillStyle = '#6f6759';
	pen.fillRect(28, 28, 8, 8);
	const map = new CanvasTexture(canvas);
	map.wrapS = map.wrapT = RepeatWrapping;
	map.repeat.set(600, 600);
	map.anisotropy = 4;
	return new MeshLambertMaterial({ map });
}

/** The car one can get into, six steps before the place where one stands first. */
function street(scene: Scene): Street {
	const car: Stand = { x: 2.2, y: 0, z: 24, fx: 0, fy: 0, fz: -1, steer: 0, kind: 'compact' };
	const body = new Mesh(new BoxGeometry(1.8, 1.4, 4.2), new MeshLambertMaterial({ color: 'teal' }));
	const put = () => void body.position.set(car.x, 0.8, car.z);
	put();
	scene.add(body);
	return {
		to: () => {},
		near: () => 0,
		warn: () => {},
		crowd: (space, _x, _z, _r, but) => {
			if (but !== 0) boxIn(space, car, { length: 4.2, width: 1.8, height: 1.4 });
		},
		parked: (x, z, reach) =>
			Math.abs(x - car.x) < 0.9 + reach && Math.abs(z - car.z) < 2.1 + reach ? 0 : -1,
		place: () => car,
		put: (_i, w) => {
			Object.assign(car, { x: w.x, z: w.z, fx: Math.sin(w.yaw), fz: -Math.cos(w.yaw) });
			body.rotation.y = -w.yaw;
			put();
		}
	};
}

export function standIn(canvas: HTMLCanvasElement): City {
	const renderer = new WebGLRenderer({ canvas, antialias: true });
	const scene = new Scene();
	const camera = new PerspectiveCamera(50, 1, 0.3, 9000);
	const sky = new Color(0xa9c3d9);
	scene.background = sky;
	scene.fog = new Fog(sky, 900, 5200);
	const sun = new DirectionalLight(0xfff2dd, 2.4);
	sun.position.set(-0.6, 1, 0.5);
	scene.add(new HemisphereLight(0xcfe2f5, 0x8a7f6c, 1.6), sun);
	const ground = new Mesh(new PlaneGeometry(6000, 6000), paving());
	ground.rotation.x = -Math.PI / 2;
	scene.add(ground);
	const walls = new Walls(houses());
	const tints = [0xd9b98c, 0xc98f6a, 0xe3d3b0, 0xb9c0b0, 0xcfa79a];
	for (const { i, ring, top } of walls.list) {
		const [[x0, z0], , [x1, z1]] = ring as [[number, number], unknown, [number, number]];
		const stone = new MeshLambertMaterial({ color: top > 90 ? 0xa3543c : tints[i % 5]! });
		const house = new Mesh(new BoxGeometry(x1 - x0, top, z1 - z0), stone);
		house.position.set((x0 + x1) / 2, top / 2, (z0 + z1) / 2);
		scene.add(house);
	}
	const at = new Vector3();
	const fake = {
		...{ scene, camera, renderer, walls, height: () => 0, quality: 'low' },
		air: airFor('summer', 'clear', 12, sunAt(DAY.summer, 12)),
		parts: [{ street: street(scene) }],
		show: () => {},
		set: () => {},
		size(width: number, height: number, ratio = 1) {
			renderer.setPixelRatio(ratio);
			renderer.setSize(width, height, false);
			camera.aspect = width / height;
			camera.updateProjectionMatrix();
		},
		stand({ eye, look, fov }: Pose) {
			camera.position.set(...eye);
			camera.fov = fov;
			camera.updateProjectionMatrix();
			camera.lookAt(at.set(...look));
		},
		draw() {
			renderer.render(scene, camera);
			const { render, memory } = renderer.info;
			return { ...render, ...memory };
		}
	};
	return fake as unknown as City;
}
