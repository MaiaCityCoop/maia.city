// The free city: one zoom from the skyline to the street, and sliders for hour, season and weather.
// What one holds in hand (controls.ts) may be there since the first picture; this gives it the whole
// city to move through, and whatever there is to ride, to play and to be taken to.
import type { City } from '../engine/city';
import { coming } from '../engine/guest/coming';
import type { Moving } from '../engine/move';
import type { Walker } from '../engine/stream/early/walker';
import { isOpen } from '../engine/wiesn/fest';
import type { View } from '../engine/zoom';
import { GameBoard } from '../modules/play/board';
import { readAddress } from './address';
import { ALL, Controls, still } from './controls';
import { foundRow } from './found';
import type { Input } from './input';
import { softener, swayRow } from './move/beer';
import { HintButton } from './move/hint';
import type { Tips } from './move/tips';
import type { Goal } from './places';
import { Rides } from './rides';
import type { Stay } from './stay';
import { store } from './stay/again';
import { isFar, Travel } from './travel';
import { follows, type Visit, visitTo } from './visit';

export { ALL };

/** What one sees first without a link that says otherwise. */
const OVER: View = { x: 0, z: 40, zoom: 0.78, yaw: -0.35, tilt: 0 };

/** Tells whoever has been taken to a stop what comes, for as long as they stand there. */
function awaits(visit: Visit, tips: Tips, time: number): void {
	const { waits, moving } = visit;
	if (!waits) return;
	const { mover: m, guests } = moving;
	const far = Math.hypot(m.walker.x - waits.x, m.walker.z - waits.z);
	if (guests.traveller.on || m.way !== 'foot' || far > 12) visit.waits = null;
	else tips.tell(coming(guests.town, waits, time) || 'The next one is on its way', 1);
}

/** Leaves the city as a film wants it, with nobody walking in it. */
function rests(city: City, moving: Moving): void {
	moving.object.visible = false;
	city.camera.near = 0.3;
	city.camera.updateProjectionMatrix();
}

/** What one could do here, as a button that is the key as well. */
const hintOf = (input: Input, canvas: HTMLCanvasElement): HintButton =>
	new HintButton(
		() => input.press(),
		canvas,
		(down) => {
			input.kept = down;
		}
	);

/** Runs the free city in a host element until the returned function is called. `on` is what somebody
 * holds in hand who walks already, and whoever that moves. */
export function explore(
	city: City,
	canvas: HTMLCanvasElement,
	host: HTMLElement,
	stay: Stay,
	on?: { given: Controls; walker: Walker }
): () => void {
	const visit = on
		? follows(city, on.walker, on.given.time)
		: visitTo(city, readAddress(location.hash)?.view ?? { ...OVER });
	const { moving } = visit;
	const { mover, guests } = moving;
	const controls = on?.given ?? new Controls(city, moving, canvas, host, stay, visit.time);
	const { input, tips, world, menu } = controls;
	controls.takes(city, moving);
	const travel = new Travel(stay, world, visit.home, city);
	travel.fair = { closed: () => !isOpen(world.season), opens: () => controls.opens() };
	const hint = hintOf(input, canvas);
	const board = new GameBoard(canvas);
	const softens = softener(canvas);
	const rides = new Rides(visit, controls, travel, stay.wished());
	controls.panel.prepend(rides.row);
	controls.folded.append(swayRow(store('localStorage'), still()), foundRow(input.signal));
	menu.button.before(hint.button);
	controls.adds(travel.button, hint.button, board.box);
	moving.object.visible = tips.rides = true;
	city.show(ALL);
	controls.joins({
		offers: ({ part }) => travel.offers(part),
		goes({ at: [x, z] }: Goal) {
			const { zoom, yaw } = mover.view;
			return travel.to({ x, z }, { zoom, yaw });
		},
		leaves: (to) => isFar(visit.home, to, stay.rung),
		busy: () => guests.busy,
		frame(time, dt) {
			visit.time = time;
			softens(time);
			hint.show(mover.hint);
			board.show(guests.game?.room ?? null, guests.game?.playing.rooms);
			tips.show(guests.traveller, dt, input.stick.touch, guests.swim, guests.wave?.surfing.phase);
		},
		tells(time) {
			awaits(visit, tips, time);
			rides.sought.look(mover.view);
			travel.show(mover.view, !guests.busy);
		}
	});
	return () => {
		controls.dispose();
		rests(city, moving);
	};
}
