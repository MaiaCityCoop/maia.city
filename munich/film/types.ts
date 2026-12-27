// The film is data. A shot is a camera move through the real city plus the world it happens in;
// the player drives the live engine with it, so nothing here is ever pre-rendered.

/** Which parts of the city existed when a chapter was made; the player hides the rest. */
export type Layer =
	| 'map'
	| 'blocks'
	| 'trees'
	| 'facades'
	| 'weather'
	| 'traffic'
	| 'people'
	| 'rooms';
export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export type Weather = 'clear' | 'cloudy' | 'overcast' | 'rain' | 'storm' | 'snow' | 'fog';

/** A camera key: where it is (metres from Marienplatz, height over ground) and what it looks at. */
export type Key = { eye: [number, number, number]; look: [number, number, number]; fov?: number };

/**
 * One line of narration. `at` and `lasts` are seconds within the shot. `voice` is kept for the file
 * of a later voice-over; nothing plays it yet.
 */
export type Cue = { id: string; at: number; lasts: number; text: string; voice?: string };

/**
 * Which kept version of a part stands in the shot, by the names in versions/index.ts. A part that is
 * not named is the newest one; `newest` says so outright.
 */
export type Mix = Partial<Record<Layer | 'light' | 'picture', string>>;
/** From second `at` the shot shows other layers or versions, wiped in over `wipe` seconds. */
export type Change = { at: number; wipe?: number; layers?: Layer[]; mix?: Mix };

export type World = { hour: number; season: Season; weather: Weather; toHour?: number };
export type Shot = {
	id: string;
	place: string;
	lasts: number;
	layers: Layer[];
	mix?: Mix;
	changes?: Change[];
	world: World;
	keys: Key[];
	cues: Cue[];
};
/**
 * A question the viewer is made to carry. It opens with one cue and closes with a later one, in this
 * episode or the next. Only the newest episode may leave one without an answer.
 */
export type Loop = { id: string; question: string; opens: string; closes?: string };
export type Episode = {
	id: string;
	title: string;
	/** What Maia herself loses if this episode's work fails. */
	stake: string;
	loops: Loop[];
	/** The question the first seconds raise. */
	hook: string;
	/** The open problem the episode ends on; the next one answers it. */
	cliffhanger: string;
	shots: Shot[];
};
