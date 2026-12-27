// Where the sun's shadow maps lie. Four squares, seen from the sun, follow the camera's view: the
// first covers the pavement at your feet with a map pixel of two centimetres, the last the skyline.
// Only numbers in here, so a gate can check them without a graphics card.
import { type Camera, Frustum, Matrix4, OrthographicCamera, Vector3 } from 'three';

export const CASCADES = 4;
/** Nothing in the centre is higher over its ground than the Frauenkirche with its 99 metres. */
const TALLEST = 115;
/** Roofs, which are what you see first when you look down from above. */
const ROOFS = 38;
/** The slices start here at the latest: closer than this the first map is sharp enough. */
const CLOSEST = 8;
const STEP = 1.25;

/**
 * The sun's own frame: left, up, and towards the sun. It is a mirror image on purpose. three draws
 * only the far sides of a house into a shadow map, and those touch the ground, so a thin line of
 * light leaked in along every wall. In a mirror the sides trade places and the near ones are drawn.
 */
export type SunFrame = { left: Vector3; up: Vector3; dir: Vector3 };

export function sunFrame(dir: Vector3, out: SunFrame): SunFrame {
	out.dir.copy(dir).normalize();
	// Straight from above "up" would be undefined; then north is up, as on a map.
	if (out.dir.y > 0.9999) out.left.set(-1, 0, 0);
	else out.left.set(0, 1, 0).cross(out.dir).normalize().negate();
	out.up.crossVectors(out.left, out.dir);
	return out;
}

/** How far away the first thing in view can be: from high above, the air in front needs no map. */
export function clearAir(above: number, down: number, fov: number): number {
	if (above <= ROOFS) return CLOSEST;
	const steepest = Math.min(Math.asin(Math.min(Math.max(down, -1), 1)) + fov / 2, Math.PI / 2);
	const first = (above - ROOFS) / Math.sin(Math.max(steepest, 0.1));
	// In steps, because every new size of a map draws it anew and moves its pixels.
	const steps = Math.floor(Math.log(Math.max(first * 0.85, CLOSEST) / CLOSEST) / Math.log(STEP));
	return CLOSEST * STEP ** steps;
}

/** The far end of the shadows: past it a house is a few pixels high and the haze has taken over. */
export const horizon = (above: number) =>
	Math.min(1500 * STEP ** Math.floor(Math.log1p(above / 250) / Math.log(STEP)), 5500);

/** Slices of the view that grow by the same factor, as the size of a pixel on the ground does. */
export function splits(near: number, far: number, out: number[]): number[] {
	for (let i = 0; i <= CASCADES; i++) out[i] = near * (far / near) ** (i / CASCADES);
	out[0] = 0;
	return out;
}

/** The smallest ball around a slice of the view. A ball keeps its size however the camera turns. */
export function ball(
	from: number,
	to: number,
	tanX: number,
	tanY: number
): { ahead: number; radius: number } {
	const wide = tanX * tanX + tanY * tanY;
	const ahead = Math.min(((from + to) / 2) * (1 + wide), to);
	return { ahead, radius: Math.hypot(to - ahead, to * Math.sqrt(wide)) };
}

/**
 * Metres from the middle of a ball towards the sun until nothing can stand in the light any more:
 * from its lowest point on the ground up to the height of the tallest tower.
 */
export function towardsSun(y: number, radius: number, climb: number, floor: number): number {
	const steep = Math.max(climb, 0.035);
	const top = floor + TALLEST;
	const fromGround = radius + (top - Math.max(y - radius, floor)) / steep;
	const fromMiddle = radius * Math.sqrt(1 / steep ** 2 - 1) + (top - y) / steep;
	return Math.min(Math.max(Math.min(fromGround, fromMiddle), 1), radius + 3300);
}

const place = new Vector3();
const clip = new Matrix4();
/** From -1..1 to 0..1 in all three directions. */
const HALF = new Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

/** One shadow map: the square it covers, and the camera that draws it from the sun. */
export class Cascade {
	readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
	readonly frustum = new Frustum();
	/** From the city to the map: x and y in 0..1 over the square, z in 0..1 away from the sun. */
	readonly matrix = new Matrix4();
	/** The middle of the square in the sun's frame, on a whole pixel of the map. */
	readonly centre = new Vector3();
	readonly frame: SunFrame = { left: new Vector3(), up: new Vector3(), dir: new Vector3() };
	/** Metres from the middle to the edge, of a map pixel, and from front to back. */
	radius = 0;
	texel = 0;
	deep = 0;
	/** Frames since it was drawn; -1 before the first time. */
	age = -1;
	/** Something in it has changed since. */
	stale = false;

	constructor() {
		this.camera.matrixAutoUpdate = false;
	}

	/** True while a ball (in the sun's frame) lies inside the square, so the map can be kept. */
	covers(x: number, y: number, radius: number): boolean {
		const room = this.radius - radius + this.texel;
		return Math.abs(x - this.centre.x) <= room && Math.abs(y - this.centre.y) <= room;
	}

	/**
	 * Lays the square around a point of the city. The middle snaps to the map's own pixels, so a
	 * house falls on the same pixels wherever the camera is and its shadow stands still.
	 */
	aim(sun: SunFrame, at: Vector3, radius: number, pixels: number, floor: number): void {
		const { left, up, dir } = this.frame;
		left.copy(sun.left);
		up.copy(sun.up);
		dir.copy(sun.dir);
		this.radius = radius;
		this.texel = (2 * radius) / pixels;
		this.centre.set(
			Math.round(at.dot(left) / this.texel) * this.texel,
			Math.round(at.dot(up) / this.texel) * this.texel,
			at.dot(dir)
		);
		const front = towardsSun(at.y, radius, dir.y, floor);
		this.deep = front + radius;
		const c = this.camera;
		c.left = c.bottom = -radius;
		c.right = c.top = radius;
		c.near = 0;
		c.far = this.deep;
		c.updateProjectionMatrix();
		place
			.set(0, 0, 0)
			.addScaledVector(left, this.centre.x)
			.addScaledVector(up, this.centre.y)
			.addScaledVector(dir, this.centre.z + front);
		c.matrixWorld.makeBasis(left, up, dir).setPosition(place);
		c.matrixWorldInverse.copy(c.matrixWorld).invert();
		clip.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
		this.frustum.setFromProjectionMatrix(clip);
		this.matrix.multiplyMatrices(HALF, clip);
	}
}

/** The tangent of half the view, sideways and up. */
export function lens(camera: Camera): [number, number] {
	const e = camera.projectionMatrixInverse.elements;
	return [e[0]!, e[5]!];
}
