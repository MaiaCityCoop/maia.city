// The one second-counter of the frontend. A view that shows how long something has
// run (avenMAIA thinking) reads seconds from here; it is a clock, not a refetch
// loop (refetches go through query() in data.svelte.ts), and no component writes its own timer.

export type Stopwatch = {
	/** Whole seconds since the last start; 0 before. */
	readonly seconds: number;
	/** Starts counting from 0; each second, after counting, calls onSecond with the count. */
	start: (onSecond?: (seconds: number) => void) => void;
	stop: () => void;
};

export function stopwatch(): Stopwatch {
	let seconds = $state(0);
	let timer: ReturnType<typeof setInterval> | undefined;
	const stop = () => {
		clearInterval(timer);
		timer = undefined;
	};
	return {
		get seconds() {
			return seconds;
		},
		start(onSecond) {
			stop();
			seconds = 0;
			timer = setInterval(() => {
				seconds++;
				onSecond?.(seconds);
			}, 1000);
		},
		stop
	};
}
