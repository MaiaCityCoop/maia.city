<script lang="ts">
	// The words on a film's cover. They leave the right half to the picture.
	import type { CoverData } from './cover';

	let { cover }: { cover: CoverData } = $props();
	const sized = (at: 0 | 1) => (node: HTMLElement) =>
		node.style.setProperty('font-size', `${cover.sizes[at]}cqw`);
	const colored = (node: HTMLElement) => node.style.setProperty('color', cover.color);
</script>

<div class="over">
	<p {@attach sized(0)}>
		{cover.words}
		<strong {@attach sized(1)} {@attach colored}>{cover.big}</strong>
	</p>
</div>

<style>
	.over {
		position: absolute;
		inset: 0;
		container-type: size;
		display: grid;
		align-items: center;
		pointer-events: none;
		background: linear-gradient(
			90deg,
			color-mix(in srgb, black 82%, transparent) 25%,
			transparent 66%
		);
	}
	p {
		width: 56%;
		margin: 0 0 0 4cqw;
		color: white;
		font-weight: 900;
		line-height: 1;
		text-transform: uppercase;
	}
	strong {
		display: block;
		font-weight: inherit;
		line-height: 0.95;
	}
</style>
