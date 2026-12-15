<script lang="ts">
	// The one logo (I-82): the singularity from the landing page (dawn-scene.svg). Never redrawn.
	// singularity.svg carries no comment: it is inlined into the first load (I-473).
	import singularity from './assets/singularity.svg';

	let { size, class: cls = '' }: { size: number | string; class?: string } = $props();
	const side = $derived(typeof size === 'number' ? `${size}px` : size);
</script>

<img src={singularity} alt="" class={cls} style:width={side} style:height={side} />

<style>
	img {
		display: block;
		flex: none;
	}
</style>
