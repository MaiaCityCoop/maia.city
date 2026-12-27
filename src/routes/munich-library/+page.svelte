<script lang="ts">
	import type { Files } from '../../../munich/plugs';
	import '../../../munich/library/library.css';
	import { dev, version } from '$app/env';
	import { resolve } from '$app/paths';
	import SignedIn from '#lib/SignedIn.svelte';

	// The bake may not have run yet: what a glob does not find is simply not there.
	const [baked] = Object.values(
		import.meta.glob('../../../munich/bake/library/things.jsonl', {
			query: '?raw',
			import: 'default'
		}) as Record<string, () => Promise<string>>
	);
	const [night] = Object.values(
		import.meta.glob('../../../munich/bake/library/night.jsonl', {
			query: '?raw',
			import: 'default'
		}) as Record<string, () => Promise<string>>
	);
	const [sheet] = Object.values(
		import.meta.glob('../../../munich/bake/library/night.webp', {
			query: '?url',
			import: 'default'
		}) as Record<string, () => Promise<string>>
	);

	/** The bundler finds what is in the folders, so a new thing is on the wall without a list. */
	const parts = {
		slots: import.meta.glob('../../../munich/plugs/slots/*.ts'),
		kept: import.meta.glob('../../../munich/plugs/kept/*/*.json') as Files,
		...{ baked, night, sheet },
		// While somebody works on the things, pictures of the last minute are already old.
		print: dev ? String(performance.timeOrigin) : version
	};

	const library = (host: HTMLElement) => {
		let close = () => {};
		let left = false;
		const start = async () => {
			const [{ openLibrary }, { sourceOf }] = await Promise.all([
				import('../../../munich/library/view/open'),
				import('../../../munich/library/view/source')
			]);
			if (left) return;
			({ close } = openLibrary(host, { source: () => sourceOf(parts), city: resolve('/munich') }));
		};
		void start();
		return () => {
			left = true;
			close();
		};
	};
</script>

<svelte:head>
	<title>What Munich is made of</title>
</svelte:head>

<SignedIn>
	<main {@attach library}></main>
</SignedIn>
