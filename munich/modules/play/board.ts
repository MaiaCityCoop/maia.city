// What a game says on the screen: the score, one line, a small panel and the button that ends it.
// All of it is text and stays text, whatever a module writes.
import { el, onPress } from '../../ui/dom';
import type { Room } from './room';

export class GameBoard {
	readonly box = el('div', { className: 'munich-game', hidden: true });
	private readonly score = el('strong');
	private readonly text = el('p');
	private readonly rows = el('pre');
	private readonly stop = el('button', { type: 'button', textContent: 'Stop' });
	private room: Room | null = null;
	private shown = '';

	constructor(canvas: HTMLElement) {
		this.text.setAttribute('role', 'status');
		this.box.append(this.score, this.text, this.rows, this.stop);
		onPress(this.stop, () => {
			this.room?.leave();
			canvas.focus({ preventScroll: true });
		});
	}

	/** Shows the game somebody plays, or the line of one they only look at. */
	show(plays: Room | null, rooms: readonly Room[] = []): void {
		this.room = plays;
		const room =
			plays ?? rooms.find(({ near, board }) => near && (board.text || board.rows.length));
		const { score, text = '', rows = [] } = room?.board ?? {};
		const said = JSON.stringify([!!room, !!plays, score, text, rows]);
		if (said === this.shown) return;
		this.shown = said;
		this.score.textContent = score ? `${score[0]} : ${score[1]}` : '';
		this.text.textContent = text;
		this.rows.textContent = rows.map((row) => row ?? '').join('\n');
		this.stop.hidden = !plays;
		this.box.hidden = !room;
	}
}
