/** Run only in a visible tab. Refresh when visible again. Dispose the timer and visibility listener together. */
export function poll(
	refresh: () => void,
	every: number,
	tab: EventTarget & { readonly hidden: boolean } = document
) {
	const tick = () => {
		if (!tab.hidden) refresh();
	};
	const timer = setInterval(tick, every);
	tab.addEventListener('visibilitychange', tick);
	return () => {
		clearInterval(timer);
		tab.removeEventListener('visibilitychange', tick);
	};
}
