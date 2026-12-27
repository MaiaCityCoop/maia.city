// The one word between the traffic and those who give lifts: which vehicles are not where the
// simulation has them, and where their bodies are instead. Whoever draws the traffic, or takes it
// for something to bump into, asks this; the simulation itself never does.
import type { Pose } from '../move/ride';

/** A body with everything its wheels and lamps need. */
export type Stray = {
	pose: Pose;
	/** Metres a second, and what they change by; metres rolled. */
	v: number;
	a: number;
	run: number;
	/** Brake lamp and indicators, as in traffic/look/material.ts. */
	on: number;
};

export type Cast = {
	/** Whether vehicle `i` is not in its place. */
	away(i: number): boolean;
	/** Its body for the picture; null when there is nothing to draw. */
	drawn(i: number): Stray | null;
};
