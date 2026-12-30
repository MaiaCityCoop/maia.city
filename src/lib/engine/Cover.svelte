<script lang="ts">
	// The words on a film's cover. On a cover of one moment they leave the right half to the picture;
	// of two, each moment has its own at its outer upper corner, and the left one lies here as it was
	// drawn, up to the cut.
	import { blobUrl } from '../blobs';
	import type { CoverData, Halves, StillData } from './cover';

	let { cover, halves }: { cover: CoverData; halves: Halves<HTMLCanvasElement> } = $props();
	const styled = (size: number, color: string) => (node: HTMLElement) => {
		node.style.setProperty('font-size', `${size}cqw`);
		node.style.setProperty('color', color);
	};
	const cut = $derived((cover.beside?.cut ?? [0.5, 0.5]).map((share) => share * 100));
	/** All that is left of the cut, or the cut itself. */
	const left = $derived(`polygon(0 0, ${cut[0]}% 0, ${cut[1]}% 100%, 0 100%)`);
	const between = $derived.by(() => {
		const [top, foot] = cut;
		const [a, b, c, d] = [top - 0.3, top + 0.3, foot + 0.3, foot - 0.3];
		return `polygon(${a}% 0, ${b}% 0, ${c}% 100%, ${d}% 100%)`;
	});
	const clipped = (shape: string) => (node: HTMLElement) => {
		node.style.setProperty('clip-path', shape);
	};
	const plate = (canvas: HTMLCanvasElement) => {
		const shape = left;
		halves.holds({
			take(from) {
				[canvas.width, canvas.height] = [from.width, from.height];
				canvas.getContext('2d')?.drawImage(from, 0, 0);
			},
			// Until then it hides all: what is drawn below is only on its way.
			show: () => canvas.style.setProperty('clip-path', shape)
		});
		return () => halves.holds(null);
	};
	/** Without a connection the cover stands as it is, only without them. */
	const face = $derived(cover.cutout && blobUrl(cover.cutout.picture).catch(() => null));
	const standing =
		({ at = 0.5, high }: NonNullable<CoverData['cutout']>) =>
		(node: HTMLElement) => {
			node.style.setProperty('left', `${at * 100}%`);
			node.style.setProperty('height', `${high * 100}%`);
		};
</script>

{#snippet words({ lines }: StillData)}
	{#each lines as line, i (i)}
		<span class="line">
			{#each line as part, k (k)}
				<span {@attach styled(part.size, part.color)}>{part.text}</span>
			{/each}
		</span>
	{/each}
{/snippet}

{#snippet somebody()}
	{#if cover.cutout}
		{#await face then src}
			{#if src}
				<img
					{src}
					crossorigin="anonymous"
					alt={cover.cutout.title}
					{@attach standing(cover.cutout)}
				/>
			{/if}
		{/await}
	{/if}
{/snippet}

{#if cover.beside}
	<div class="over two">
		<canvas {@attach plate} aria-hidden="true"></canvas>
		<div class="cut" {@attach clipped(between)}></div>
		<p>{@render words(cover)}</p>
		<p class="right">{@render words(cover.beside)}</p>
		{@render somebody()}
	</div>
{:else if cover.scene}
	<div class="over drawn">
		<p>{@render words(cover)}</p>
		{@render somebody()}
	</div>
{:else}
	<div class="over one">
		<p>{@render words(cover)}</p>
		{@render somebody()}
	</div>
{/if}

<style>
	.over {
		position: absolute;
		inset: 0;
		container-type: size;
		pointer-events: none;
	}
	.one {
		display: grid;
		align-items: center;
		background: linear-gradient(
			90deg,
			color-mix(in srgb, black 82%, transparent) 25%,
			transparent 66%
		);
	}
	p {
		margin: 0;
		white-space: nowrap;
	}
	.one p {
		margin-left: 4cqw;
		font-weight: 900;
		line-height: 1;
		text-transform: uppercase;
	}
	.two canvas,
	.cut {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	.two canvas {
		background: var(--sand);
	}
	.cut {
		background: white;
	}
	.two p {
		position: absolute;
		top: 2.8cqw;
		left: 2.8cqw;
	}
	.drawn p {
		padding-top: 6cqw;
	}
	.two p,
	.drawn p {
		font-family: var(--heading);
		font-weight: 800;
		line-height: 0.92;
		letter-spacing: var(--tracking-tight);
		text-shadow:
			0 0.3cqw 2.4cqw color-mix(in srgb, black 70%, transparent),
			0 0.15cqw 0.5cqw color-mix(in srgb, black 65%, transparent);
	}
	.two .right {
		left: auto;
		right: 2.8cqw;
	}
	img {
		position: absolute;
		bottom: 0;
		transform: translateX(-50%);
		filter: drop-shadow(0 0 1.2cqw color-mix(in srgb, black 55%, transparent));
	}
	.line {
		display: flex;
		align-items: baseline;
		gap: 1.6cqw;
	}
	.drawn .line {
		justify-content: center;
		gap: 4cqw;
	}
	.right .line {
		justify-content: flex-end;
	}
</style>
