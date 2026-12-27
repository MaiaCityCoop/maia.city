// How a surface stands alone: a slab as wide as its picture is in the city, and a ball of it, which
// shows how it shines at every angle. The picture is grown small, so that a gallery opens quickly.
import {
	BoxGeometry,
	DataTexture,
	LinearFilter,
	LinearMipmapLinearFilter,
	Mesh,
	MeshStandardMaterial,
	RepeatWrapping,
	SphereGeometry,
	SRGBColorSpace,
	type Texture
} from 'three';
import { grow } from '../../engine/materials/grown';
import { lookOf, type MaterialName } from '../../engine/materials/names';
import { weathered } from '../../engine/surface';
import type { Shown } from '../families';
import { alone } from './alone';

const SIDE = 256;
/** A ball this large beside the slab, as a share of the slab. */
const BALL = 0.3;

function picture(bytes: Uint8Array, name: string): Texture {
	const texture = new DataTexture(bytes, SIDE, SIDE);
	texture.name = name;
	texture.wrapS = texture.wrapT = RepeatWrapping;
	texture.magFilter = LinearFilter;
	texture.minFilter = LinearMipmapLinearFilter;
	texture.generateMipmaps = true;
	texture.anisotropy = 8;
	texture.needsUpdate = true;
	return texture;
}

/** The bytes a surface has in the city, sorted the way a plain material of three.js reads them. */
function pictures(name: MaterialName, row: { seed: number }) {
	const { photo, lean } = grow(name, SIDE, row);
	const [colour, normal, rough] = [0, 1, 2].map(() => new Uint8Array(photo.length).fill(255));
	for (let i = 0; i < SIDE * SIDE; i++) {
		const from = i * 4;
		// Grown pictures begin at the top, the graphics card counts from the bottom.
		const to = ((SIDE - 1 - Math.floor(i / SIDE)) * SIDE + (i % SIDE)) * 4;
		const [x, y] = [lean[from]! / 127.5 - 1, lean[from + 1]! / 127.5 - 1];
		const out = Math.round((Math.sqrt(Math.max(0, 1 - x * x - y * y)) / 2 + 0.5) * 255);
		colour!.set(photo.subarray(from, from + 3), to);
		normal!.set([lean[from]!, lean[from + 1]!, out], to);
		rough![to + 1] = photo[from + 3]!;
	}
	const map = picture(colour!, `${name} colour`);
	map.colorSpace = SRGBColorSpace;
	return {
		map,
		normalMap: picture(normal!, `${name} lean`),
		roughnessMap: picture(rough!, `${name} rough`)
	};
}

/** Seed 1 is the surface as the city has it; every other one is its neighbour from the same row. */
export function skinAlone(name: MaterialName, row: { seed: number }, seed: number): Shown {
	const look = lookOf(name);
	const own = { ...row, seed: (row.seed + seed - 1) % 100_000 };
	const maps = pictures(name, own);
	const material = weathered(
		new MeshStandardMaterial({ ...maps, roughness: 1, metalness: look.metal ?? 0 }),
		{ soak: look.soak ?? 0.35, film: look.film ?? 0.2 }
	);
	const wide = look.metres;
	const slab = new Mesh(new BoxGeometry(wide, wide, wide * 0.05), material);
	slab.position.set(-wide * 0.2, wide / 2, 0);
	const round = new SphereGeometry(wide * BALL, 48, 32);
	const uv = round.getAttribute('uv');
	// Once round the ball is six of its radii, so the picture keeps its true size there too.
	for (let i = 0; i < uv.count; i++)
		uv.setXY(i, uv.getX(i) * Math.PI * 2 * BALL, uv.getY(i) * Math.PI * BALL);
	const ball = new Mesh(round, material);
	ball.position.set(wide * 0.45, wide * BALL, wide * 0.4);
	for (const mesh of [slab, ball]) mesh.castShadow = mesh.receiveShadow = true;
	return alone([slab, ball], {
		dispose() {
			slab.geometry.dispose();
			round.dispose();
			material.dispose();
			for (const map of Object.values(maps)) map.dispose();
		}
	});
}
