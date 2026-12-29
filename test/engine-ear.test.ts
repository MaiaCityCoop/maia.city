// The browser's sound: woken by a touch, and believed only when time passes in it.
import { expect, test } from 'bun:test';
import { Ear } from '../src/lib/engine/ear';

/** A browser's sound that runs once it is asked and allowed, as Safari's does. */
function browser({ touched = false, stuck = false, slow = 0 } = {}) {
	const is = { touched, stuck, opened: 0, asked: 0 };
	const open = () => {
		is.opened++;
		let state = 'suspended';
		let began = 0;
		return {
			get state() {
				return state;
			},
			get currentTime() {
				const passed = performance.now() - began - slow;
				return state === 'running' && !is.stuck ? Math.max(passed / 1000, 0) : 0;
			},
			resume() {
				is.asked++;
				if (!is.touched) return new Promise(() => {});
				began = performance.now();
				state = 'running';
				return Promise.resolve();
			},
			close: async () => {
				state = 'closed';
			}
		} as unknown as AudioContext;
	};
	return { is, ear: new Ear(open, 1_500) };
}

test('without a touch there is no sound, and the next touch brings it', async () => {
	const { is, ear } = browser();
	expect(await ear.wake()).toBe(false);
	is.touched = true;
	expect(await ear.wake()).toBe(true);
	expect(is.opened).toBe(1);
});

test('the browser is asked within the touch itself, also while an earlier one is waited for', () => {
	const { is, ear } = browser();
	void ear.wake();
	expect(is.asked).toBe(1);
	void ear.wake();
	expect(is.asked).toBe(2);
});

test('a sound that says it runs and stands is left for a new one', async () => {
	const { is, ear } = browser({ touched: true, stuck: true });
	expect(await ear.wake()).toBe(false);
	is.stuck = false;
	expect(await ear.wake()).toBe(true);
	expect(is.opened).toBe(2);
});

test('headphones that take more than a second to begin keep their sound', async () => {
	const { is, ear } = browser({ touched: true, slow: 1_100 });
	expect(await ear.wake()).toBe(true);
	expect(is.opened).toBe(1);
});

test('one that stopped giving sound is left, and the next touch opens another', async () => {
	const { is, ear } = browser({ touched: true });
	expect(await ear.wake()).toBe(true);
	ear.lost(ear.context);
	expect(await ear.wake()).toBe(true);
	expect(is.opened).toBe(2);
});

test('a new one is opened in the touch, while the one before is still waited for', async () => {
	const { is, ear } = browser({ touched: true, slow: 300 });
	const before = ear.context;
	void ear.wake();
	ear.fresh();
	expect(before.state).toBe('closed');
	expect(await ear.wake()).toBe(true);
	expect(is.opened).toBe(2);
	expect(ear.context.state).toBe('running');
});
