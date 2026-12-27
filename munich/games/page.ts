// The page around games/solo.ts: with keys and thumbs as in the city, or driven by look.ts.
import { readAddress } from '../ui/address';
import { el, everyFrame } from '../ui/dom';
import { Input } from '../ui/input';
import { HintButton } from '../ui/move/hint';
import type { Manifest } from '../modules/door/contract';
import type { Addresses } from '../modules/play';
import { GameBoard } from '../modules/play/board';
import { Room } from '../modules/play/room';
import { GameSolo } from './solo';

type Given = { manifest: Manifest; files: Omit<Addresses, 'room'>; plays: boolean };
declare global {
	var given: Given;
	var solo: GameSolo;
}

const canvas = document.querySelector('canvas')!;
const host = canvas.parentElement!;
const { manifest, files, plays } = globalThis.given;
const stage = new GameSolo(canvas, manifest, { ...files, room: async () => ({ Room }) });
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
			stage.step(input.update(dt, mover), dt);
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
