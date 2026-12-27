<script lang="ts">
	import '../film/subtitles.css';
	import './munich.css';
	import './thumbs.css';
	import type { ViewName } from './open';
	import { failed } from './stay';
	import { watchVersion } from './stay/again';

	let { view }: { view: ViewName } = $props();

	/** The engine is large, so it loads only once one of the two pages is open. */
	const city = (host: HTMLElement) => {
		let close = () => {};
		let left = false;
		const unwatch = watchVersion();
		const start = async () => {
			const [{ open }, { files }] = await Promise.all([import('./open'), import('./files')]);
			if (!left) close = open(host, files, view).close;
		};
		start().catch((error) => left || failed(host, error));
		return () => {
			left = true;
			unwatch();
			close();
		};
	};
</script>

<main {@attach city}></main>

<style>
	/* Fixed, so that the app's own page has nothing to scroll; as high as the address bar leaves. */
	main {
		position: fixed;
		inset: 0;
		height: 100dvh;
	}
</style>
