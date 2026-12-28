// The page around games/solo.ts: with keys and thumbs as in the city, or driven by look.ts.
import { readAddress } from '../ui/address';
import { el, everyFrame } from '../ui/dom';
import { Input } from '../ui/input';
import { HintButton } from '../ui/move/hint';
import type { Manifest } from '../modules/door/contract';
import type { Addresses } from '../modules/play';
import { GameBoard } from '../modules/play/board';
import { Room } from '../modules/play/room';
import type { Part } from '../engine/part';
import type { Kit } from '../engine/parts';
import { buildRoof } from './rooftop-football/roof';
import { GameSolo } from './solo';
import { buildTables } from './table-tennis/place';

type Given = { manifest: Manifest; files: Omit<Addresses, 'room'>; plays: boolean };
declare global {
	var given: Given;
	var solo: GameSolo;
}

/** What the city builds at the place of a game, if it has a part of its own there. */
const SPOTS: Record<string, (kit: Kit) => Part | Promise<Part>> = {
	'table-tennis': buildTables,
	'rooftop-football': buildRoof
};

const canvas = document.querySelector('canvas')!;
const host = canvas.parentElement!;
const { manifest, files, plays } = globalThis.given;
const spot = SPOTS[manifest.name]?.({
	height: () => 0,
	pass: (step: Parameters<Kit['pass']>[0]) => globalThis.solo.pass(step)
} as unknown as Kit) as Part | undefined; // Only a city that streams has to wait for it.
const stage = new GameSolo(canvas, manifest, { ...files, room: async () => ({ Room }) }, spot);
globalThis.solo = stage;

function play(): void {
	const input = new Input(canvas);
	const hint = new HintButton(
		() => input.press(),
		canvas,
		(down) => {
			input.kept = down;
		}
	);
	const board = new GameBoard(canvas);
	const cost = el('output', { className: 'munich-meter' });
	host.append(input.stick.base, hint.button, board.box, cost);
	const size = () =>
		stage.size(host.clientWidth, host.clientHeight, Math.min(devicePixelRatio, 1.5));
	new ResizeObserver(size).observe(host);
	const mover = stage.guests.traveller.m;
	stage.world = readAddress(location.hash)?.world ?? stage.world;
	canvas.focus();
	everyFrame(
		(seconds) => {
			const dt = Math.min(seconds, 0.05);
			const wish = input.update(dt, mover);
			// What a drag has gathered is taken here, or the view would go on turning.
			input.lead(mover, stage.town);
			stage.step(wish, dt);
			stage.draw(dt);
			hint.show(mover.hint);
			const { game } = stage.guests;
			board.show(game?.room ?? null, game?.playing.rooms);
			const room = stage.playing.rooms[0];
			cost.textContent = room
				? `step ${room.link.took.toFixed(1)} ms, page ${room.cost.toFixed(2)} ms ${[...room.link.told].join('; ')}`
				: [...stage.playing.broken.values()].join();
		},
		() => {}
	);
}
if (plays) play();
