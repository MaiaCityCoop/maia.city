<script lang="ts">
	// The asset library: one asset alone, part by part, over the code and
	// settings it is made from.
	import type { Manifest } from '../../../api/shared';
	import { Orbit } from './clock.svelte';
	import Chips from './Chips.svelte';
	import EngineView from './EngineView.svelte';
	import { type AssetData, dataOf, linked, type ProgramData } from './scene';
	import type { Stage } from './stage';
	import Viewport from './Viewport.svelte';
	import { Viewed } from './viewed.svelte';

	const viewed = new Viewed();
	const orbit = new Orbit();
	orbit.turn = 0.3;
	const m = $derived(viewed.manifest);
	const asset = $derived(m && dataOf<AssetData>(m.docs[m.root]));
	const program = $derived(m && asset && linked(m, asset.program));
	const parts = $derived(program ? dataOf<ProgramData>(program).parts : []);
	/** Which parts stand there: one, or (null) the pieces among them. */
	let part = $state<string | null>(null);

	/** The parts before the first that covers a whole floor are what stands on it. */
	const PIECES = 6;
	const names = $derived(part && parts.includes(part) ? [part] : parts.slice(0, PIECES));
	async function prepare(stage: Stage, manifest: Manifest) {
		const { width, height } = await stage.lay(manifest, manifest.docs[manifest.root], names);
		orbit.look = [0, height * 0.42, 0];
		orbit.far = Math.max(width * 1.6, height * 2.8, 0.6);
	}
</script>

<EngineView kind="asset" heading="Assets" {viewed}>
	{#snippet picture(manifest, tag)}
		{#key names.join()}
			<Viewport
				{manifest}
				{tag}
				{prepare}
				{orbit}
				label={manifest.docs[manifest.root].title}
				moment={() => ({ second: 0, camera: orbit.camera })}
			/>
		{/key}
	{/snippet}
	<Chips
		label="Parts"
		items={[
			{ key: '', label: 'together', on: names.length > 1, pick: () => (part = null) },
			...parts.map((name) => ({
				key: name,
				label: name.replaceAll('_', ' '),
				on: part === name,
				pick: () => (part = name)
			}))
		]}
	/>
</EngineView>
