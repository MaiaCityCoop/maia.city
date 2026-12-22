<script lang="ts">
	// The Dashboard's look into Brand motion: the streets, a scene that
	// fills a wide box, still until the card is pointed at.
	import Stage, { calm } from './Stage.svelte';
	import { SCENES } from './scenes';

	const streets = SCENES.find((s) => s.id === 'paths')!;
	let { playing }: { playing: boolean } = $props();
</script>

<Stage scene={streets} seed={7} playing={playing && !calm()} />
