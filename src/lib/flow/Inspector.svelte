<script lang="ts" module>
	/** A mail flow as mail.flows answers it (I-149): the mail a mail actor sends, with its numbers. */
	export type MailFlow = {
		name: string;
		trigger: string;
		conditions: string[];
		delay: number;
		template: string;
		stream: string;
		mail: { subject: string; text: string };
		numbers: {
			total: number;
			delivered: number;
			opened: number;
			bounced: number;
			failed: number;
			last_sent: string | null;
		};
	};
</script>

<script lang="ts">
	// I-317: the inspector of one node, in the shell's right aside (the drawer on a phone): its
	// declaration, its numbers, the picked route's steps through it, and what waits there and why.
	// A mail actor also shows the mail it sends, rendered with sample values (mail.flows).
	import AsideMeta, { type MetaRow } from '../shell/AsideMeta.svelte';
	import AsideSection from '../shell/AsideSection.svelte';
	import { stamp } from '../format';
	import { TYPES } from './FlowNode.svelte';
	import type { FlowNode, Lane, Outbox } from './graph';
	import type { Lit, Route } from './route';

	let {
		node: n,
		lane,
		outbox,
		route,
		lit,
		mail
	}: {
		node: FlowNode;
		lane: Lane | null;
		outbox: Outbox;
		route: Route | null;
		lit: Lit;
		mail: MailFlow | null;
	} = $props();

	const when = (at: string | null) => (at ? stamp(at) : 'never');
	const ad = $derived(outbox.adapters.find((a) => a.adapter === n.name));
	const numbers = $derived(lane?.numbers.states.find((s) => s.state === n.name));
	const taken = (from: string, to: string) =>
		lane?.numbers.edges.find((e) => e.from === from && e.to === to)?.taken ?? 0;

	const rows = $derived.by((): MetaRow[] => {
		const base: MetaRow[] = [
			{ label: 'Type', value: TYPES[n.type].label },
			{ label: 'Of', value: n.type === 'actor' ? '' : (n.kind ?? '') }
		];
		if (n.type === 'actor' && lane)
			return [
				...base,
				{ label: 'What', value: lane.description },
				{ label: 'Starts in', value: lane.initial },
				{ label: 'States', value: lane.states.length },
				{ label: 'Transitions', value: lane.transitions.length },
				{ label: 'Accepts', value: lane.messages.join(', ') },
				{ label: 'Through', value: lane.effects.join(', ') || 'no adapter' }
			];
		if (n.type === 'state' && numbers)
			return [
				...base,
				{ label: 'In it now', value: numbers.instances },
				{ label: 'Handled', value: numbers.handled },
				{ label: 'Failed', value: numbers.failed },
				{ label: 'Waiting', value: numbers.waiting },
				{ label: 'Last step', value: when(numbers.last) }
			];
		if (n.type === 'trigger' || n.type === 'operation')
			return [...base, { label: 'What', value: n.sub }];
		if (n.type === 'adapter' && ad)
			return [
				...base,
				{ label: 'Sends', value: ad.writes.join(', ') },
				{ label: 'Budget', value: `${ad.perMinute} a minute, ${ad.perHour} an hour` },
				{ label: 'Waiting', value: ad.waiting }
			];
		if (n.type === 'outbox') return [...base, { label: 'Waiting', value: outbox.waiting }];
		// I-369: a story's step: what it is, what starts it, the states behind it and its plumbing.
		if (n.type === 'step') {
			const st = (n.states ?? []).map((s) => lane?.numbers.states.find((x) => x.state === s));
			return [
				...base,
				{ label: 'Detail', value: n.sub },
				{ label: 'Starts on', value: n.start ?? '' },
				{
					label: 'States',
					value: n.states?.length
						? st.map((x) => (x ? `${x.state} (${x.instances})` : '')).join(', ')
						: 'none: read from the trace'
				},
				{
					label: 'Last step',
					value: n.states?.length
						? when(
								st
									.map((x) => x?.last ?? null)
									.reduce((a, b) => (!a ? b : !b ? a : a > b ? a : b), null)
							)
						: ''
				},
				{ label: 'Through', value: n.note ?? '' }
			];
		}
		return base;
	});

	/** The transitions in and out of a state, with how often each was taken. */
	const moves = $derived(
		n.type === 'state' && lane
			? lane.transitions.filter(([f, t]) => f === n.name || t === n.name)
			: []
	);
	/** The picked route's steps through this node. */
	const steps = $derived(
		(route?.steps ?? []).filter((s) => {
			if (!n.kind || !s.subject.startsWith(`${n.kind}:`)) return false;
			if (n.type === 'state') return s.from === n.name || s.to === n.name;
			if (n.type === 'trigger') return s.type === n.name;
			if (n.type === 'step') return !!n.states?.some((x) => x === s.from || x === s.to);
			return n.type === 'actor';
		})
	);
	const why = $derived(lit.waits.get(n.id));
</script>

<AsideMeta heading={n.name} {rows} />

{#if why}
	<AsideSection heading="Waits here">
		<p class="why text-sm">{why}</p>
	</AsideSection>
{/if}

{#if moves.length}
	<AsideSection heading="Transitions">
		<ul class="text-sm">
			{#each moves as [from, to] (`${from}>${to}`)}
				<li>{from} &rarr; {to} · <strong>{taken(from, to)}</strong> taken</li>
			{/each}
		</ul>
	</AsideSection>
{/if}

{#if n.type === 'outbox'}
	<AsideSection heading="Per adapter">
		<ul class="text-sm">
			{#each outbox.adapters as a (a.adapter)}
				<li>
					<strong>{a.adapter}</strong>: {a.waiting} waiting · {a.perMinute}/min · {a.perHour}/h
				</li>
			{/each}
		</ul>
	</AsideSection>
{/if}

{#if steps.length}
	<AsideSection heading={`Route of ${route?.subject}`}>
		<ol class="text-sm">
			{#each steps as s, i (i)}
				<li class:bad={s.outcome !== 'ok'}>
					<strong>{s.type}</strong>, {s.from} &rarr; {s.to}{#if s.outcome !== 'ok'}
						&nbsp;· {s.outcome}
					{/if}
				</li>
			{/each}
		</ol>
	</AsideSection>
{/if}

{#if mail}
	<AsideSection heading="The mail">
		<p class="meta text-sm">{mail.template} · {mail.stream} · {mail.trigger}</p>
		<p><strong>{mail.mail.subject}</strong></p>
		<pre>{mail.mail.text}</pre>
		<p class="meta text-sm">
			{mail.numbers.total} sent · {mail.numbers.delivered} delivered · {mail.numbers.opened} opened
			·
			{mail.numbers.bounced} bounced · {mail.numbers.failed} failed · last
			{when(mail.numbers.last_sent)}
		</p>
	</AsideSection>
{/if}

<style>
	ul,
	ol {
		margin: 0;
		padding-left: 1.1rem;
		overflow-wrap: anywhere;
	}
	.why {
		margin: 0;
		color: var(--amber-dark);
	}
	.bad {
		color: var(--red);
	}
	.meta {
		color: var(--muted);
	}
	pre {
		max-height: 14rem;
		overflow: auto;
		white-space: pre-wrap;
		font: 0.8rem / 1.4 var(--sans);
	}
</style>
