<script lang="ts">
	// The asset library: one asset alone, part by part, with the settings of its shape and of each
	// material, and the code behind both. The code is read here; it is written through the ops.
	import type { Manifest } from '../../../api/shared';
	import AsideNav from '../shell/AsideNav.svelte';
	import { Orbit } from './clock.svelte';
	import Code from './Code.svelte';
	import Dials from './Dials.svelte';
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
	let slot = $state<string | null>(null);
	const slots = $derived(Object.keys(asset?.materials ?? {}));
	const material = $derived(slots.includes(slot ?? '') ? slot! : (slots[0] ?? null));

	/** The dials of a program with the asset's own values, kept at `path` in the asset. */
	const rows = (of: ProgramData, own: Record<string, number>, path: string) =>
		Object.entries(of.params ?? {}).map(([name, d]) => ({
			...d,
			path: `${path}.${name}`,
			value: own[name] ?? d.value
		}));
	const shape = $derived(
		program && asset ? rows(dataOf<ProgramData>(program), asset.params, 'params') : []
	);
	const surface = $derived.by(() => {
		if (!m || !asset || !material) return [];
		const { shader, params } = asset.materials[material];
		return rows(dataOf<ProgramData>(linked(m, shader)), params, `materials.${material}.params`);
	});

	/** The parts before the first that covers a whole floor are what stands on it. */
	const PIECES = 6;
	const names = $derived(part && parts.includes(part) ? [part] : parts.slice(0, PIECES));
	async function prepare(stage: Stage, manifest: Manifest) {
		const { width, height } = await stage.lay(manifest, manifest.docs[manifest.root], names);
		orbit.look = [0, height * 0.42, 0];
		orbit.far = Math.max(width * 1.6, height * 2.8, 0.6);
	}
	const words = (name: string) => name.replaceAll('_', ' ');
</script>

<EngineView kind="asset" heading="Assets" {viewed}>
	{#snippet picture(manifest, tag)}
		{#key names}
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
	{#snippet aside()}
		<AsideNav
			heading="Parts"
			items={[
				{ key: '', label: 'Together', on: names.length > 1, pick: () => (part = null) },
				...parts.map((name) => ({
					key: name,
					label: words(name),
					on: part === name,
					pick: () => (part = name)
				}))
			]}
		/>
		{#if viewed.root}
			<Dials {viewed} id={viewed.root} heading="Shape" rows={shape} />
			<AsideNav
				heading="Materials"
				items={slots.map((name) => ({
					key: name,
					label: words(name),
					on: name === material,
					pick: () => (slot = name)
				}))}
			/>
			{#if material}
				<Dials {viewed} id={viewed.root} heading={`Material: ${words(material)}`} rows={surface} />
			{/if}
		{/if}
	{/snippet}
	{#if viewed.docs.length}
		<Code docs={viewed.docs} focus={viewed.doc?.id ?? null} onFocus={(id) => (viewed.focus = id)} />
	{/if}
</EngineView>
