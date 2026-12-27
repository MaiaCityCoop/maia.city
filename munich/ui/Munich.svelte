<script lang="ts">
	import '../film/subtitles.css';
	import './munich.css';
	import type { ViewName } from './open';

	let { view }: { view: ViewName } = $props();

	/** The engine is large, so it loads only once one of the two pages is open. */
	const city = (host: HTMLElement) => {
		let close = () => {};
		let left = false;
		const start = async () => {
			const [{ open }, { files }] = await Promise.all([import('./open'), import('./files')]);
			if (!left) close = open(host, files, view).close;
		};
		void start();
		return () => {
			left = true;
			close();
		};
	};
</script>

<main {@attach city}></main>

<style>
	main {
		height: 100dvh;
	}
</style>
