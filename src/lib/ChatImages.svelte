<script lang="ts">
	// I-232: the images of a chat message as thumbnails; while one is being written, each can be
	// removed. Stored images are read the one way (BlobImage, I-284), as the artifact view does.
	import BlobImage from './BlobImage.svelte';
	import Icon from './Icon.svelte';
	import type { Attached } from './maia-images';

	let { images = $bindable(), removable = false }: { images: Attached[]; removable?: boolean } =
		$props();
	const remove = (i: number) => (images = images.filter((_, k) => k !== i));
</script>

{#snippet placeholder()}
	<span class="placeholder" role="img" aria-label="Image"></span>
{/snippet}

{#if images.length}
	<div class="images" class:pending={removable}>
		{#each images as img, i (img.hash + i)}
			<figure class="radius-sm">
				<BlobImage hash={img.hash} url={img.src} alt="Sent to avenMAIA" fallback={placeholder} />
				{#if removable}
					<button
						type="button"
						class="radius-pill"
						aria-label="Remove image {i + 1}"
						onclick={() => remove(i)}
					>
						<Icon name="x" size={12} />
					</button>
				{/if}
			</figure>
		{/each}
	</div>
{/if}

<style>
	.images {
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: 0.4rem;
		margin: -0.2rem 0 0.5rem 3rem;
	}
	.images.pending {
		justify-content: flex-start;
		margin: 0;
	}
	/* the thumbnail's round corners: the figure clips its image (or placeholder) */
	figure {
		position: relative;
		margin: 0;
		overflow: hidden;
	}
	.images :global(img),
	.placeholder {
		display: block;
		width: 4.5rem;
		height: 4.5rem;
		object-fit: cover;
		background: var(--sand);
	}
	/* I-283: a round x in the thumbnail's corner. */
	button {
		position: absolute;
		top: 0.2rem;
		right: 0.2rem;
		width: 1.4rem;
		height: 1.4rem;
		display: grid;
		place-items: center;
		background: var(--paper);
	}
</style>
