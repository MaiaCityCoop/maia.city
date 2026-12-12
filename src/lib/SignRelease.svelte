<script lang="ts">
	// I-11: the one human step before live. The release waiting in Proposal is signed with the
	// person's passkey; it then goes live by itself. A deliberate write control: a button, no
	// input field (G-5). Admins only; the API refuses agents.
	import { errorText, op } from './data.svelte';
	import { startAuthentication } from '@simplewebauthn/browser';
	import { untrack } from 'svelte';
	import { REPO } from './intents.svelte';
	import {
		cardOrder,
		chips,
		gateLine,
		gateOrder,
		numbersLine,
		principleLines,
		type ReleaseIntent,
		signLabel
	} from './release-card';

	type Release = { id: string; name: string; intents: ReleaseIntent[] } & (
		| { next_sha: string }
		| {
				snapshot: string;
				digest: string;
				candidate: string;
				artifact: string;
				stage: { run_id: string; evidence: string };
		  }
	);

	// I-291: the board leaves out its own card for an intent the review already shows.
	let {
		carried = $bindable([]),
		onOpen,
		revision
	}: { revision: string; carried?: string[]; onOpen?: (name: string) => void } = $props();

	let release = $state<Release | null>(null);
	let busy = $state(false);
	let note = $state<string | null>(null);
	let failed = $state<string | null>(null);
	let more = $state<Record<string, boolean>>({});

	let request = 0;
	async function load() {
		const seq = ++request;
		const data = await op<Release | null>('release.pending').catch((e) => {
			if (seq === request) failed = errorText(e);
			return null;
		});
		if (seq !== request) return;
		release = data;
		carried = release?.intents.map((i) => i.id) ?? [];
	}

	async function signIt() {
		const selected = release;
		if (!selected || busy) return;
		busy = true;
		note = null;
		failed = null;
		try {
			const options = await op<Parameters<typeof startAuthentication>[0]['optionsJSON']>(
				'release.challenge',
				{ release: selected.id, ...('snapshot' in selected ? { digest: selected.digest } : {}) }
			);
			const response = await startAuthentication({ optionsJSON: options });
			const done = await op<{ signed_by: string }>('release.sign', {
				release: selected.id,
				response
			});
			note = `Signed by ${done.signed_by}. Deployment is pending.`;
			await load();
		} catch (e) {
			failed = errorText(e);
		} finally {
			busy = false;
		}
	}

	$effect(() => {
		void revision;
		untrack(() => {
			void load();
		});
	});
</script>

{#if release}
	<button
		type="button"
		class="sign"
		disabled={busy}
		title={`${release.name}: ${('candidate' in release ? release.candidate : release.next_sha).slice(0, 7)}, ${release.intents.map((i) => i.name).join(', ')}`}
		onclick={signIt}
	>
		{busy ? 'Signing...' : signLabel(release.intents)}
	</button>
{/if}
<!-- I-291: one compact card per intent (I-272's review): title, a chip row (loosens in red first)
     and its numbers; the First principles, the gate changes and the diff open on tap. I-14: the
     gate changes are part of what the signature covers. -->
{#if release}
	{#if 'snapshot' in release}
		<details class="rcard">
			<summary>Snapshot {release.snapshot} · {release.candidate.slice(0, 10)}</summary>
			<p>Release archive <code>{release.artifact}</code></p>
			<a href={REPO + '/actions/runs/' + release.stage.run_id} target="_blank" rel="noreferrer"
				>Review staging run</a
			>
			<p>Staging evidence <code>{release.stage.evidence}</code></p>
		</details>
	{/if}
	<ul class="review" aria-label="What this release carries">
		{#each cardOrder(release.intents) as i (i.id)}
			<li class="rcard">
				<details>
					<summary>
						<span class="rtitle"><b>{i.name}</b> {i.title}</span>
						<span class="chips">
							{#each chips(i) as c (c.text)}
								<span class="chip" class:loud={c.loud}>
									{c.text}
								</span>
							{/each}
						</span>
						{#if i.numbers}
							<span class="meta">{numbersLine(i)}</span>
						{/if}
					</summary>
					<dl class="principles">
						{#each principleLines(i.principles) as p, k (k)}
							{@const key = `${i.id}:${k}`}
							<div>
								{#if p.label}
									<dt>{p.label}</dt>
								{/if}
								<dd class:clamp={!more[key]}>{p.text}</dd>
								{#if p.text.length > 90}
									<button type="button" class="more" onclick={() => (more[key] = !more[key])}>
										{more[key] ? 'less' : 'more'}
									</button>
								{/if}
							</div>
						{/each}
					</dl>
					{#if i.gates.length}
						<ul class="gates" aria-label={`Gate changes by ${i.name}`}>
							{#each gateOrder(i.gates) as g (g.name)}
								<li title={g.title} class:loud={g.loosens}>{gateLine(g)}</li>
							{/each}
						</ul>
					{/if}
					<p class="links">
						{#if i.pr_number}
							<a href={`${REPO}/pull/${i.pr_number}/files`} target="_blank"> diff </a>
						{/if}
						{#if onOpen}
							<button type="button" class="more" onclick={() => onOpen(i.name)}>
								open {i.name}
							</button>
						{/if}
					</p>
				</details>
			</li>
		{/each}
	</ul>
{/if}
{#if note}
	<p class="note" role="status">{note}</p>
{/if}
{#if failed}
	<p class="note" role="alert">{failed}</p>
{/if}

<style>
	.review {
		list-style: none;
		margin: 0.35rem 0 0;
		padding: 0;
		font-size: 0.75rem;
	}
	.rcard {
		overflow-wrap: anywhere;
		margin-top: 0.35rem;
		padding: 0.45rem 0.6rem;
		border-radius: 10px;
		background: var(--card);
		box-shadow: var(--shadow);
		min-width: 0;
	}
	summary {
		cursor: pointer;
		list-style: none;
		display: grid;
		gap: 0.2rem;
	}
	summary::-webkit-details-marker {
		display: none;
	}
	/* I-291: collapsed, a card is at most two title lines, one chip row and one muted line. */
	.rtitle {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
		overflow-wrap: anywhere;
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem;
		max-height: 2.6rem;
		overflow: hidden;
	}
	.chip {
		padding: 0 0.4rem;
		border-radius: 999px;
		background: var(--line);
		color: var(--muted);
		font-size: 0.68rem;
		white-space: nowrap;
	}
	.chip.loud {
		background: var(--red);
		color: var(--card);
		font-weight: 700;
	}
	.meta {
		color: var(--muted);
		font-size: 0.68rem;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.principles {
		margin: 0.4rem 0 0;
	}
	.principles div + div {
		margin-top: 0.2rem;
	}
	dt {
		font-weight: 700;
		font-size: 0.68rem;
		color: var(--muted);
	}
	dd {
		margin: 0;
		overflow-wrap: anywhere;
	}
	dd.clamp {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
	}
	.more {
		border: 0;
		background: none;
		padding: 0;
		font: inherit;
		font-size: 0.68rem;
		color: var(--muted);
		text-decoration: underline;
		cursor: pointer;
	}
	.gates {
		list-style: none;
		margin: 0.4rem 0 0;
		padding: 0;
		font-size: 0.7rem;
		color: var(--muted);
	}
	.links {
		display: flex;
		gap: 0.6rem;
		margin: 0.35rem 0 0;
		font-size: 0.7rem;
	}
	.loud {
		color: var(--red);
		font-weight: 700;
	}
	/* I-77: brand yellow, the column's full width, one line. */
	.sign {
		display: block;
		width: 100%;
		box-sizing: border-box;
		font: inherit;
		font-size: 0.85rem;
		font-weight: 700;
		padding: 0.55rem 0.8rem;
		border-radius: 10px;
		border: 0;
		background: var(--amber);
		color: var(--amber-ink);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		cursor: pointer;
		box-shadow: var(--shadow);
	}
	.sign:hover {
		filter: brightness(1.05);
	}
	.sign:disabled {
		opacity: 0.6;
		cursor: wait;
	}
	/* I-77: the signed state takes the same full-width slot as the button. */
	.note {
		display: block;
		width: 100%;
		box-sizing: border-box;
		margin: 0.35rem 0 0;
		padding: 0.45rem 0.8rem;
		border-radius: 10px;
		background: color-mix(in srgb, var(--amber) 22%, var(--card));
		color: var(--ink);
		font-size: 0.8rem;
	}
</style>
