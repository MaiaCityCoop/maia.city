<script lang="ts">
	// The one logo (I-82): Maia City's star, drawn in dots on its disc. `large` has the dots for big
	// sizes; `star` is the star alone, for a surface that is its own disc. Never redrawn.
	import mark from './assets/mark.svg';
	import markLarge from './assets/mark-large.svg';
	import starOnly from './assets/star.svg';

	let {
		size,
		large = false,
		star = false,
		class: cls = ''
	}: { size: number | string; large?: boolean; star?: boolean; class?: string } = $props();
	const side = $derived(typeof size === 'number' ? `${size}px` : size);
	const src = $derived(large ? markLarge : star ? starOnly : mark);
</script>

<img {src} alt="" class={cls} style:width={side} style:height={side} />

<style>
	img {
		display: block;
		flex: none;
	}
</style>
