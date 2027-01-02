<script lang="ts">
	// The hour of a world that has a day. What one sees is a face, a component of the engine like
	// those in the chat: it gets the hours and which one it is, and says where each of them lies.
	import type { Link } from '../../../api/shared';
	import FaceView from '../faces/FaceView.svelte';
	import { atHour } from '../format';

	let { face, hour = $bindable() }: { face: Link; hour: number } = $props();

	const items = Array.from({ length: 25 }, (_, h) => ({ title: atHour(h) }));
	const data = $derived({ title: atHour(hour), value: Math.round(hour * 100) / 100, items });
</script>

<div>
	<FaceView link={face} {data} onpull={(at) => (hour = at)} />
</div>

<style>
	div {
		flex: none;
		width: clamp(12rem, 26vw, 17rem);
	}
	/* On a narrow screen it has a line of its own. */
	@media (max-width: 30rem) {
		div {
			order: 1;
			width: 100%;
		}
	}
</style>
