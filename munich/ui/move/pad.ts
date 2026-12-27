// A gamepad: left stick moves, right stick looks, the triggers are gas and brake or up and down,
// the lowest button is the one key, the shoulder buttons are the zoom.
const DEAD = 0.14;
const stick = (v = 0) => (Math.abs(v) < DEAD ? 0 : (v - Math.sign(v) * DEAD) / (1 - DEAD));

export type Pad = {
	x: number;
	y: number;
	lookX: number;
	lookY: number;
	/** Right trigger less left trigger. */
	pull: number;
	zoom: number;
	fast: boolean;
	hold: boolean;
	act: boolean;
};

export class Pads {
	private acted = false;
	private readonly now: Pad = {
		...{ x: 0, y: 0, lookX: 0, lookY: 0, pull: 0, zoom: 0 },
		...{ fast: false, hold: false, act: false }
	};

	/** The first gamepad's state, or null when there is none. */
	read(): Pad | null {
		const pad = navigator.getGamepads?.().find((p) => p?.connected);
		if (!pad) return null;
		const { axes, buttons } = pad;
		const on = (i: number) => buttons[i]?.pressed ?? false;
		const { now } = this;
		now.x = stick(axes[0]);
		now.y = -stick(axes[1]);
		now.lookX = stick(axes[2]);
		now.lookY = -stick(axes[3]);
		now.pull = (buttons[7]?.value ?? 0) - (buttons[6]?.value ?? 0);
		now.zoom = Number(on(4)) - Number(on(5));
		now.fast = on(10) || on(2);
		now.hold = on(1);
		now.act = on(0) && !this.acted;
		this.acted = on(0);
		return now;
	}
}
