// The graphics card belongs to the whole machine, and the browser may take it back: a phone that ran
// out of memory, a laptop that slept. It is given back only to whoever asks to keep the picture.

type Told = {
	lost: () => void;
	/** It has been away for a while now. */
	late: () => void;
	back: () => void;
};

/** Milliseconds after which nobody should have to wait without a way on. */
const LONG = 6000;

export function watchCard(canvas: EventTarget, told: Told, long = LONG): () => void {
	let waiting: ReturnType<typeof setTimeout> | undefined;
	const lost = (event: Event) => {
		event.preventDefault();
		clearTimeout(waiting);
		waiting = setTimeout(told.late, long);
		told.lost();
	};
	const back = () => {
		clearTimeout(waiting);
		told.back();
	};
	canvas.addEventListener('webglcontextlost', lost);
	canvas.addEventListener('webglcontextrestored', back);
	return () => {
		clearTimeout(waiting);
		canvas.removeEventListener('webglcontextlost', lost);
		canvas.removeEventListener('webglcontextrestored', back);
	};
}
