// What a kept version hands to the city. Its own code stays as it was; make.ts beside it translates.
import type { Object3D, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import type { HeightAt } from '../city/height';
import type { Arrays } from '../city/pack';
import type { Air, Frame } from '../engine/part';
import type { Sun } from '../engine/sun';

export type Kit = {
	/** The map data the version was made with, by its first name: ground, buildings, props. */
	data: Record<string, Arrays>;
	height: HeightAt;
	/** The city's scene for a picture, a scene of its own for a light. */
	scene: Scene;
	camera: PerspectiveCamera;
	renderer: WebGLRenderer;
};
export type Shown = { object: Object3D; update(frame: Frame): void };
/** Sun, sky and haze. */
export type Lamp = {
	readonly now: Sun;
	readonly exposure: number;
	set(air: Air): void;
	follow(camera: PerspectiveCamera, look: Vector3): void;
};
/** How a frame gets onto the screen. */
export type Picture = {
	size(width: number, height: number, ratio: number, screen?: number): void;
	render(frame: Frame): void;
};
export type Kept<T> = {
	/** When it was made, and what it was. */
	at: string;
	says: string;
	/** What was wrong with it, if it was. */
	broke?: string;
	data: string[];
	load: () => Promise<{ make: (kit: Kit) => T }>;
};
