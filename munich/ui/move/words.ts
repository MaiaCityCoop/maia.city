// The one line on the screen: what the key would do now, in the words somebody would use who points
// at the thing. Short, about the thing in front of one and never about keys.
import { WISHES, type Wanted } from '../../engine/guest/spots';

/** What engine/guest/travel.ts and engine/move/change.ts say; both fill in the same five words. */
export type Told = {
	does: string;
	kind: string;
	line: string;
	to: string;
	stop: string;
	/** The train goes no farther than this stop. */
	last?: boolean;
};

/** Things without a line number, as one gets into them, out of them and asks for the end. */
const THINGS: Record<string, { on: string; off: string; stop: string }> = {
	car: { on: 'Get into the car', off: 'Get out', stop: 'Ask to be let out' },
	taxi: { on: 'Get into the taxi', off: 'Get out', stop: 'Ask to be let out' },
	van: { on: 'Climb into the van', off: 'Climb out', stop: 'Ask to be let out' },
	motorcycle: { on: 'Sit up behind the rider', off: 'Get off', stop: 'Ask to be let off' },
	rickshaw: { on: 'Get into the rickshaw', off: 'Get out', stop: 'Ask to be let out' },
	bicycle: { on: 'Ride along on the bicycle', off: 'Hop off', stop: 'Ask to be let off' },
	rowboat: { on: 'Get into the rowing boat', off: 'Step ashore', stop: 'Ask to be rowed ashore' },
	pedalo: { on: 'Get into the pedal boat', off: 'Step ashore', stop: 'Ask to go ashore' },
	surfboard: { on: 'Take the surfboard', off: 'Climb out', stop: '' },
	seat: { on: 'Sit down here', off: 'Stand up', stop: '' },
	bench: { on: 'Sit down at the table', off: 'Stand up', stop: '' }
};
const LINES: Record<string, string> = { bus: 'bus ', tram: 'tram ' };

const lineOf = ({ kind, line }: Told): string => {
	const name = LINES[kind];
	if (name) return line ? name + line : `the ${kind}`;
	return line ? `the ${line}` : 'the train';
};

function boards(told: Told): string {
	const thing = THINGS[told.kind];
	if (thing) return thing.on;
	const name = lineOf(told);
	return told.to ? `Get on ${name} to ${told.to}` : `Get on ${name}`;
}

const SAYS: Record<string, (told: Told) => string> = {
	fly: () => 'Let the drone go',
	land: () => 'Come down here',
	board: boards,
	leave: ({ kind, stop, last }) =>
		THINGS[kind]?.off ?? (last ? 'Last stop. ' : '') + (stop ? `Get off at ${stop}` : 'Get off'),
	sit: () => 'Sit by the window',
	stand: () => 'Stand up',
	drive: () => 'Take the wheel',
	cycle: () => 'Take the bicycle',
	out: ({ kind }) => (TWO.has(kind) ? 'Get off' : 'Get out'),
	hail: () => 'Hold out your hand for a lift',
	stop: ({ kind }) => THINGS[kind]?.stop ?? 'Ask to get off',
	// The board: one takes turns with everybody else, jumps, and may let go.
	jump: () => 'Jump onto the wave',
	'let go': () => 'Let yourself fall',
	// At a table in a tent: engine/wiesn/visit/tab.ts.
	order: () => 'Order a litre',
	again: () => 'Order another litre',
	clink: () => 'Clink glasses with your table',
	drink: () => 'Drink'
};
/** What is going on while the key has nothing to do, or only takes back what was asked. */
const WAITS: Record<string, string> = {
	wait: 'Stop waiting for a lift',
	asked: 'Stopping where it is safe',
	served: 'Your litre is on its way'
};
/** What one sits on and not in. */
const TWO = new Set(['bike', 'cargo', 'motorcycle']);

/** What the line says, or nothing when there is nothing to do. */
export function words(told: Told): string {
	// The water says itself what one can do in it: engine/guest/swim/words.ts.
	if (told.kind === 'swim') return told.line;
	// So does a game: munich/modules.
	if (told.kind === 'game') return told.line;
	if (told.does === 'wait' && told.kind === 'surfboard') return 'Somebody is on the wave. Wait';
	if (told.does === 'brake') return `Brake to get ${TWO.has(told.kind) ? 'off' : 'out'}`;
	return SAYS[told.does]?.(told) ?? WAITS[told.does] ?? '';
}
/** Whether the key does something now, or the line only tells what is going on. */
export const idle = ({ does, kind }: Told): boolean =>
	does === 'asked' ||
	does === 'served' ||
	does === 'brake' ||
	(does === 'wait' && kind === 'surfboard');

/** What a tap on the picture reaches for, too. The way out has only its button, so that nobody is
 * thrown off a tram by a finger that wanted to look around. */
const TAPS = new Set([
	...['board', 'sit', 'drive', 'cycle', 'jump', 'swim'],
	...['order', 'again', 'clink', 'drink', 'play', 'up', 'down']
]);
export const taps = ({ does }: Told): boolean => TAPS.has(does);

/** Where one can ask to be taken. */
const PLACES: Record<Wanted, string> = {
	tram: 'a tram',
	bus: 'a bus',
	train: 'a train',
	lift: 'a car or taxi',
	bicycle: 'a bicycle',
	boat: 'a boat',
	wave: 'the wave',
	swim: 'a swim',
	yard: 'a back yard',
	match: 'the football ground',
	tent: 'an Oktoberfest tent',
	fair: 'an Oktoberfest ride'
};
/** What one reads when there is no such thing to be taken to. */
export const NONE = Object.fromEntries(
	WISHES.map((wish) => [wish, `There is no way to ${PLACES[wish]} right now. Try again soon`])
) as Record<Wanted, string>;
export const RIDES = WISHES.map((wish) => ({ wish, label: PLACES[wish] }));
