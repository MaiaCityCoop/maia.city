// The film is data. A shot is a camera move through the real city plus the world it happens in;
// the player drives the live engine with it, so nothing here is ever pre-rendered.

/** Which parts of the city existed when a chapter was made; the player hides the rest. */
export type Layer = 'map' | 'blocks' | 'trees' | 'facades' | 'weather' | 'traffic' | 'people';
export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export type Weather = 'clear' | 'cloudy' | 'overcast' | 'rain' | 'storm' | 'snow' | 'fog';

/** A camera key: where it is (metres from Marienplatz, height over ground) and what it looks at. */
export type Key = { eye: [number, number, number]; look: [number, number, number]; fov?: number };

/**
 * One line of narration. `at` and `lasts` are seconds within the shot. A voice-over later fills in
 * `voice` (a file); the player then waits for the recording when it runs longer than the text.
 */
export type Cue = { id: string; at: number; lasts: number; text: string; voice?: string };

export type World = { hour: number; season: Season; weather: Weather; toHour?: number };
export type Shot = {
	id: string;
	place: string;
	lasts: number;
	layers: Layer[];
	world: World;
	keys: Key[];
	cues: Cue[];
};
export type Episode = {
	id: string;
	title: string;
	/** The question the first seconds raise. */
	hook: string;
	/** The open problem the episode ends on; the next one answers it. */
	cliffhanger: string;
	shots: Shot[];
};
