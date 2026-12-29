<script lang="ts">
	// The words on a film's cover. They leave the right half to the picture.
	import type { CoverData } from './cover';

	let { cover }: { cover: CoverData } = $props();
	const styled = (size: number, color: string) => (node: HTMLElement) => {
		node.style.setProperty('font-size', `${size}cqw`);
		node.style.setProperty('color', color);
	};
</script>

<div class="over">
	<p>
		{#each cover.lines as line, i (i)}
			<span class="line">
				{#each line as part, k (k)}
					<span {@attach styled(part.size, part.color)}>{part.text}</span>
				{/each}
			</span>
		{/each}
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
		margin: 0 0 0 4cqw;
		font-weight: 900;
		line-height: 1;
		text-transform: uppercase;
		white-space: nowrap;
	}
	.line {
		display: flex;
		align-items: baseline;
		gap: 1.6cqw;
	}
</style>
