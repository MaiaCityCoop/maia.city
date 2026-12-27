// The one camera, from standing in the street to hanging over the whole city. Shown is the camera
// itself with the pyramid it sees, for its picture is whatever happens to stand in front of it.
import {
	BoxGeometry,
	BufferAttribute,
	BufferGeometry,
	CylinderGeometry,
	DoubleSide,
	Group,
	LineBasicMaterial,
	LineSegments,
	Mesh,
	MeshStandardMaterial,
	Vector3
} from 'three';
import { place, reach, WALK } from '../../engine/zoom';
import type { Family } from '../families';
import { alone, ask, free } from './alone';

export type View = {
	/** 0 stands in the street, 1 sees the whole city. Everything between is a valid view. */
	zoom: number;
	/** Radians: 0 looks north, turning clockwise; and how far the eyes look up or down. */
	yaw: number;
	tilt: number;
};

/** A small camera whose lens is at the origin and looks along -z. */
function body(): Mesh[] {
	const black = new MeshStandardMaterial({ color: 0x1c1d20, roughness: 0.55 });
	const glass = new MeshStandardMaterial({ color: 0x0b1626, roughness: 0.08, metalness: 0.4 });
	const case_ = new BoxGeometry(0.42, 0.3, 0.24).translate(0, 0, 0.3);
	const tube = new CylinderGeometry(0.11, 0.12, 0.2, 40).rotateX(Math.PI / 2).translate(0, 0, 0.1);
	const pane = new CylinderGeometry(0.095, 0.095, 0.01, 40).rotateX(Math.PI / 2);
	const top = new BoxGeometry(0.14, 0.07, 0.14).translate(0, 0.18, 0.3);
	return [
		new Mesh(case_, black),
		new Mesh(tube, black),
		new Mesh(top, black),
		new Mesh(pane, glass)
	];
}

/** What it sees, up to `far` metres: four edges and a frame. 16:9, as the films are. */
function sees(fov: number, far: number): LineSegments {
	const high = Math.tan((fov * Math.PI) / 360) * far;
	const wide = (high * 16) / 9;
	const corners = [
		[-wide, -high],
		[wide, -high],
		[wide, high],
		[-wide, high]
	].map(([x, y]) => [x!, y!, -far]);
	const at = corners.flatMap((c, i) => [0, 0, 0, ...c, ...c, ...corners[(i + 1) % 4]!]);
	const lines = new BufferGeometry();
	lines.setAttribute('position', new BufferAttribute(Float32Array.from(at), 3));
	return new LineSegments(lines, new LineBasicMaterial({ color: 0xc8472b }));
}

export const cameras: Family<View> = {
	name: 'camera.view',
	version: 1,
	about: {
		family: 'cameras',
		grown: 'all',
		from: 'one number from the street to the sky, and from it distance, height, angle and lens (engine/zoom.ts); films add a list of such places and seconds (film/)',
		lacks:
			'eye height, distances and lenses are constants in that file; the walker’s head and the drone move by rules of their own in engine/move/',
		alike: true
	},
	says: 'In: zoom, direction, tilt. Out: eye, look and lens. The model stands 2 m high at most, and its red frame is what a 16:9 picture would hold; far views are drawn smaller by the same scale.',
	own: {
		street: { zoom: 0, yaw: 0, tilt: 0 },
		walk: { zoom: WALK, yaw: 0, tilt: 0 },
		roofs: { zoom: 0.45, yaw: 0, tilt: 0 },
		city: { zoom: 1, yaw: 0, tilt: 0 }
	},
	limits: { zoom: [0, 1], yaw: [-6.2832, 6.2832], tilt: [-1.35, 1.35] },
	most: { calls: 6, triangles: 1_000, mb: 0.2 },
	cost: (row, key) => ask(cameras.show!(row, 1, key)),
	show(row) {
		const { eye, look, fov } = place({ x: 0, z: 0, ...row }, () => 0);
		// Kilometres have to fit on a table: the way to the ground is drawn at most 6 m long.
		const scale = Math.min(6 / Math.max(reach(row.zoom), 6), 1);
		const head = new Group();
		const parts = [...body(), sees(fov, Math.max(3 * scale, 1.6))];
		head.add(...parts);
		head.position.set(0, Math.max(eye[1] * scale, 0.9), 0);
		const way = new Vector3(...look).sub(new Vector3(...eye));
		head.lookAt(head.position.clone().add(way));
		// lookAt turns an object's +z to the point; this one looks along -z as cameras do.
		head.rotateY(Math.PI);
		const pole = new Mesh(
			new CylinderGeometry(0.018, 0.018, head.position.y - 0.15, 12),
			new MeshStandardMaterial({ color: 0x8a8d92, roughness: 0.4, side: DoubleSide })
		);
		pole.position.set(0, (head.position.y - 0.15) / 2, 0);
		for (const part of [...parts.slice(0, 4), pole]) part.castShadow = true;
		return alone([head, pole], { dispose: () => free([head, pole]) }, { eye, look, fov });
	}
};
