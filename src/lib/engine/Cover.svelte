<script lang="ts">
	// The words on a film's cover. On a cover of one moment they leave the right half to the picture;
	// of two, each moment has its own at its outer upper corner, and the left one lies here as it was
	// drawn, up to the cut.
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

{#if cover.beside}
	<div class="over two">
		<canvas {@attach plate} aria-hidden="true"></canvas>
		<div class="cut" {@attach clipped(between)}></div>
		<p>{@render words(cover)}</p>
		<p class="right">{@render words(cover.beside)}</p>
	</div>
{:else}
	<div class="over one">
		<p>{@render words(cover)}</p>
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
	.line {
		display: flex;
		align-items: baseline;
		gap: 1.6cqw;
	}
	.right .line {
		justify-content: flex-end;
	}
</style>
