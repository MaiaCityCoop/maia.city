// The frame of an episode and the form a writer fills for one place. Both are data: the frame says
// what every episode has, in which order and for how long; the form says what is special here.
// make.ts turns the two into an episode, short.ts turns one scene of it into an upright film.
import type { Take, Taking } from '../lens';
import type { Change, Cue, Episode, Key, Layer, Mix, World } from '../types';
import type { WorldOf } from '../worldof';

export type V3 = [number, number, number];
export type Range = readonly [least: number, most: number];
export type Shape = readonly [wide: number, high: number];

/**
 * How long a question stays open: until the final scene, for some scenes, until the next episode,
 * until the end of the series, or until people answer it outside.
 */
export type Kind = 'film' | 'small' | 'next' | 'series' | 'life';

/** One fixed place in every episode. */
export type Section = {
	id: string;
	name: string;
	/** What it has to do, for the writer. */
	must: string;
	seconds: Range;
	/** Where it may begin, as a share of the whole film. */
	begins?: Range;
	/** What its shots have to show between them. */
	holds: readonly string[];
	opens?: Kind;
	closes?: Kind;
	/** It lies in the last seconds of another section and has no shot of its own. */
	inside?: string;
};

export type Frame = {
	name: string;
	version: number;
	sections: readonly Section[];
	/** Other things a shot may say it shows, beside those the sections ask for. */
	also: readonly string[];
	/** Seconds before, after and before again, from one camera that does not move. */
	opening: { before: number; after: number; again: number };
	film: {
		seconds: Range;
		scenes: Range;
		words: Range;
		/** Words a second at which Maia speaks, and the largest share of the film in which she does. */
		pace: number;
		talks: number;
		/** At least so many gaps without a word, each at least so many seconds long. */
		silences: { count: number; seconds: number };
		/** The great question is open by this second, want and price are said by that one. */
		asked: number;
		wanted: number;
		/** The longest time in which nothing changes. */
		still: number;
		/** Two shots in a row are too much alike below this ratio of size and these degrees. */
		alike: { size: number; turn: number };
		/** Degrees either side of straight behind the camera where the sun may not stand. */
		flat: number;
		/** Words in the final scene, and metres its camera may end from where it began. */
		final: { words: number; back: number };
	};
	/** What has to turn, and in which share of the film. */
	beats: readonly { id: string; says: string; within: Range }[];
	joins: readonly string[];
	scene: { seconds: Range };
	short: {
		shape: Shape;
		/** The first line begins at this second. */
		first: number;
		/** Shares of the picture that the buttons and texts of an app cover. */
		covered: Covered;
		/** Letters of one line that still leave the picture free, and the widest angle, in degrees. */
		letters: number;
		widest: number;
	};
	words: {
		/** Never said. */
		never: readonly string[];
		/** A first line that begins with one of these leans on something said before. */
		leansFirst: readonly string[];
		/** So does any line that holds one of these. */
		leans: readonly string[];
	};
	/** Kinds of question that may stay open. */
	stays: readonly Kind[];
};
export type Covered = { top: number; bottom: number; left: number; right: number };

/** What the city looks like in a state that was kept, and where one can see that it was so. */
export type State = {
	says: string;
	evidence: string;
	layers: Layer[];
	mix?: Mix;
	world?: Partial<World>;
	take?: Take;
	missing?: string;
};
/** Something true, and where that can be checked. */
export type Proof = { what: string; evidence: string };
/** Second of the shot, what Maia says, and a name if a question or a turn needs to point at it. */
export type Line = [at: number, text: string, name?: string];
export type Question = { id: string; kind: Kind; text: string; opens: string; closes?: string };
/** A short's own first or last line: in place of a named line, or in the silence beside it. */
export type Own = { text: string; instead?: string };

export type ShotForm = {
	id: string;
	lasts: number;
	/** What one sees, for whoever films it. */
	picture: string;
	keys: Key[];
	lines?: Line[];
	shows?: string[];
	/** The section it belongs to, if not the one of its scene. */
	part?: string;
	place?: string;
	layers?: Layer[];
	mix?: Mix;
	changes?: Change[];
	world?: Partial<World>;
	take?: Take;
	/** What one hears, in words or by the names in engine/sound/scenes. */
	sound?: string;
	/** The second of the city at which the shot begins, if it does not simply run on. */
	from?: number;
	/** What has to stay in the middle of an upright picture, if not what the camera looks at. */
	subject?: V3;
	/** Its own upright camera. `fov` is the angle across the narrow side, as in a wide picture. */
	upright?: Key[];
	/** What the city cannot do yet for this shot. */
	missing?: string;
};

export type SceneForm = {
	id: string;
	/** Of the short; the scene itself carries no title in the film. */
	title: string;
	part: string;
	place: string;
	light: string;
	/** How it hangs on the scene before: the first one opens, all others say but or therefore. */
	joined: 'opens' | 'but' | 'therefore';
	/** What the city has at the end of the scene that it did not have at its beginning. */
	fresh: Proof;
	question: { text: string; opens: string; closes: string };
	/** The line or the shot at which it turns. */
	turn: string;
	answer: string;
	/** Which of the frame's beats it carries. */
	beat?: string;
	short: { first: Own; last: Own };
	world?: Partial<World>;
	shots: ShotForm[];
};

/** What an episode's world has beside its light and lens: for eyes, ears and skin. */
export type Senses = {
	colours: readonly [string, string, string];
	/** The colour that appears a single time. */
	once: string;
	sense: string;
	/** Ground tone, the sound one grows fond of, the one that calls, and when all falls silent. */
	sounds: { ground: string; near: string; far: string; silence: string };
	signature: { says: string; shot: string };
};

/** Everything that is special to one place. The rest is the frame's. */
export type Form = {
	id: string;
	/** Not shown to anybody yet. */
	draft: boolean;
	/** The frame it was written for, as name@version. */
	frame: string;
	title: string;
	/** Which words of the title promise something, and the shot in which it is really seen. */
	promises: { words: string; shot: string }[];
	place: { name: string; at: readonly [x: number, z: number] };
	/** The camera of the before and after. It does not move. */
	fixed: Key;
	world: WorldOf;
	senses: Senses;
	before: State;
	after: State;
	/** What really went wrong while this place was built. */
	mishaps: Proof[];
	creature: string;
	/** The one we follow, what Maia wants for them, and what is lost if she fails. */
	follow: string;
	want: { says: string; line: string };
	price: { says: string; line: string };
	whose: {
		first: string;
		cares: string;
		last: string;
		/** One single thing that could be, for two or three seconds, and the shot that shows it. */
		seed: { says: string; shot: string };
		/** Film, season and vision in one line. */
		floors: string;
	};
	questions: Question[];
	/** Every number Maia says, and where it was counted. */
	facts: Proof[];
	/** The kept version of every part this film shows; `newest` says so outright. */
	pins: Mix;
	scenes: SceneForm[];
	/** One unbroken shot; the frame puts it at the end of the last scene. */
	final: Omit<ShotForm, 'id' | 'part'>;
	/** Inside the last seconds of the final scene. `line` is said there, if anything is. */
	next: { place: string; wrong: string; question: string; lasts: number; line?: string };
};

/** A shot with what film/types.ts cannot hold yet; the player leaves it aside. */
export type FramedShot = Taking & {
	part: string;
	scene: string;
	/** The second of the city at which it begins. */
	from: number;
	picture: string;
	sound?: string;
	subject?: V3;
	upright?: Key[];
};
export type FramedScene = Omit<SceneForm, 'shots' | 'world' | 'question' | 'short'> & {
	/** With the ids of cues instead of the names of lines, as in all that follows. */
	question: SceneForm['question'];
	short: SceneForm['short'];
	/** Its first shot in the film, how many it has, and its seconds. */
	first: number;
	count: number;
	from: number;
	to: number;
};
export type Framed = Omit<Episode, 'shots'> & {
	shots: FramedShot[];
	frame: string;
	draft: boolean;
	shape: Shape;
	/** Shares of the picture in which no subtitle may stand. */
	subtitles?: Covered;
	senses: Senses;
	scenes: FramedScene[];
	/** Questions that stay open beyond the next episode; Loop cannot say that yet. */
	stays: Question[];
};
export type { Cue };
