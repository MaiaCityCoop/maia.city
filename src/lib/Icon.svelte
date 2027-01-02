<script lang="ts" module>
	// Drawn line icons, one per stage, plus a few for the UI. No emoji, no icon font.
	export type IconName =
		| 'idea'
		| 'delegated'
		| 'defined'
		| 'working'
		| 'reviewing'
		| 'merged'
		| 'flask'
		| 'proposal'
		| 'shipping'
		| 'live'
		| 'archived'
		| 'arrow'
		| 'back'
		| 'link'
		| 'file'
		| 'check'
		| 'x'
		| 'stop'
		| 'question'
		| 'gauge'
		| 'commit'
		| 'branch'
		| 'pr'
		| 'path'
		| 'note'
		| 'chevron'
		| 'memory'
		| 'story'
		| 'people'
		| 'badge'
		| 'mail'
		| 'home'
		| 'up'
		| 'plus'
		| 'arrow-up'
		| 'down'
		| 'mic'
		| 'recording'
		| 'youtube'
		| 'tiktok'
		| 'instagram'
		| 'linkedin'
		| 'panel-left'
		| 'panel-right'
		| 'bolt'
		| 'frame'
		| 'node'
		| 'diamond'
		| 'tray'
		| 'plug'
		| 'play'
		| 'pause'
		| 'sound'
		| 'silent'
		| 'cube'
		| 'expand'
		| 'shrink'
		| 'sun'
		| 'moon';
</script>

<script lang="ts">
	let { name, size = 20 }: { name: IconName; size?: number } = $props();
</script>

<svg
	width={size}
	height={size}
	viewBox="0 0 24 24"
	fill="none"
	stroke="currentColor"
	stroke-width="1.7"
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
>
	{#if name === 'delegated'}
		<path d="M4 12h11" />
		<path d="m11 8 4 4-4 4" />
		<circle cx="19" cy="12" r="2" />
	{:else if name === 'idea'}
		<path d="M12 3v2M5.6 5.6l1.4 1.4M3 12h2M19 12h2M17 7l1.4-1.4" />
		<path d="M8.5 15a5 5 0 1 1 7 0c-.8.7-1.2 1.4-1.3 2.3h-4.4c-.1-.9-.5-1.6-1.3-2.3Z" />
		<path d="M10 20h4" />
	{:else if name === 'defined'}
		<circle cx="12" cy="12" r="8.5" />
		<circle cx="12" cy="12" r="5" />
		<circle cx="12" cy="12" r="1.5" fill="currentColor" />
	{:else if name === 'working'}
		<path d="M20 12a8 8 0 1 1-2.3-5.6" />
		<path d="M20 4v4.5h-4.5" />
		<path d="M12 8v4l2.5 2" />
	{:else if name === 'reviewing'}
		<circle cx="10.5" cy="10.5" r="6.5" />
		<path d="m15.5 15.5 5 5M7.8 10.6l2 2 3.6-4" />
	{:else if name === 'merged'}
		<circle cx="6" cy="5" r="2" />
		<circle cx="6" cy="19" r="2" />
		<circle cx="18" cy="12" r="2" />
		<path d="M6 7v10M6 9c0 3 4 3 10 3" />
	{:else if name === 'shipping'}
		<path d="M3 12h13M12 6l6 6-6 6" />
		<path d="M20 5v14" />
	{:else if name === 'flask'}
		<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9V3" />
		<path d="M7.5 15h9" />
	{:else if name === 'proposal'}
		<path
			d="M12 3l2.4 2.1 3.1-.4.6 3.1 2.6 1.8-1.4 2.8 1.4 2.8-2.6 1.8-.6 3.1-3.1-.4L12 21l-2.4-2.1-3.1.4-.6-3.1-2.6-1.8 1.4-2.8L3.3 9.6l2.6-1.8.6-3.1 3.1.4Z"
		/>
		<path d="M9 12l2 2 4-4" />
	{:else if name === 'live'}
		<path d="M12 2l1.6 8.4L22 12l-8.4 1.6L12 22l-1.6-8.4L2 12l8.4-1.6Z" />
	{:else if name === 'archived'}
		<rect x="3" y="4" width="18" height="5" rx="1.5" />
		<path d="M5 9v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9M10 13h4" />
	{:else if name === 'arrow'}
		<path d="M5 12h14M13 6l6 6-6 6" />
	{:else if name === 'panel-left'}
		<rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
		<path d="M9.5 4.5v15M5.8 9h1.4M5.8 12h1.4" />
	{:else if name === 'panel-right'}
		<rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
		<path d="M14.5 4.5v15M16.8 9h1.4M16.8 12h1.4" />
	{:else if name === 'back'}
		<path d="M19 12H5M11 6l-6 6 6 6" />
	{:else if name === 'link'}
		<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
		<path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
	{:else if name === 'file'}
		<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z" />
		<path d="M14 3v5h5" />
	{:else if name === 'x'}
		<path d="M6 6l12 12M18 6L6 18" />
	{:else if name === 'stop'}
		<circle cx="12" cy="12" r="8.5" />
		<path d="M6 6l12 12" />
	{:else if name === 'question'}
		<circle cx="12" cy="12" r="8.5" />
		<path d="M9.5 9.7a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.1.9-1.1 1.8M12 16.6v.1" />
	{:else if name === 'gauge'}
		<path d="M4 16a8 8 0 1 1 16 0" />
		<path d="M12 16l4-5" />
	{:else if name === 'commit'}
		<circle cx="12" cy="12" r="3.5" />
		<path d="M3 12h5.5M15.5 12H21" />
	{:else if name === 'branch'}
		<circle cx="6" cy="5" r="2" />
		<circle cx="6" cy="19" r="2" />
		<circle cx="18" cy="7" r="2" />
		<path d="M6 7v10M18 9c0 5-12 3-12 8" />
	{:else if name === 'pr'}
		<circle cx="6" cy="5" r="2" />
		<circle cx="6" cy="19" r="2" />
		<circle cx="18" cy="19" r="2" />
		<path d="M6 7v10M18 17V9a3 3 0 0 0-3-3h-4M13 4l-2 2 2 2" />
	{:else if name === 'path'}
		<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />
	{:else if name === 'note'}
		<path d="M5 5h14M5 10h14M5 15h9" />
	{:else if name === 'memory'}
		<path d="M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 6 0V7a3 3 0 0 0-3-3Z" />
		<path d="M15 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-6 0" />
	{:else if name === 'story'}
		<path d="M4 5h16v11H9l-5 4Z" />
		<path d="M8 9h8M8 12h5" />
	{:else if name === 'people'}
		<circle cx="9" cy="8" r="3" />
		<path d="M3 20a6 6 0 0 1 12 0" />
		<circle cx="17" cy="9" r="2.5" />
		<path d="M16 14a5 5 0 0 1 5 5" />
	{:else if name === 'badge'}
		<circle cx="12" cy="9" r="5" />
		<path d="M9 13.5 8 21l4-2 4 2-1-7.5" />
	{:else if name === 'mail'}
		<rect x="3" y="5" width="18" height="14" rx="2" />
		<path d="m4 7 8 6 8-6" />
	{:else if name === 'chevron'}
		<path d="M9 6l6 6-6 6" />
	{:else if name === 'home'}
		<path d="M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-5h-6v5H5a1 1 0 0 1-1-1z" />
	{:else if name === 'up'}
		<path d="M6 15l6-6 6 6" />
	{:else if name === 'plus'}
		<path d="M12 5v14M5 12h14" />
	{:else if name === 'arrow-up'}
		<path d="M12 19V5M6 11l6-6 6 6" />
	{:else if name === 'down'}
		<path d="M6 9l6 6 6-6" />
	{:else if name === 'mic'}
		<path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3Zm-7 9a7 7 0 0 0 14 0M12 19v3" />
	{:else if name === 'recording'}
		<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" />
	{:else if name === 'youtube'}
		<rect x="2.5" y="5.5" width="19" height="13" rx="4" />
		<path d="M10 9.2v5.6l4.8-2.8Z" fill="currentColor" />
	{:else if name === 'tiktok'}
		<path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5" />
		<path d="M14 3c.4 2.6 2.2 4.2 5 4.4" />
	{:else if name === 'instagram'}
		<rect x="3" y="3" width="18" height="18" rx="5" />
		<circle cx="12" cy="12" r="4" />
		<circle cx="17.3" cy="6.7" r="0.6" fill="currentColor" />
	{:else if name === 'linkedin'}
		<rect x="3" y="3" width="18" height="18" rx="3" />
		<path d="M8 10.5V16M8 7.6v.1M11.5 16v-5.5M11.5 13c0-1.6 1-2.6 2.4-2.6s2.1 1 2.1 2.6V16" />
	{:else if name === 'check'}
		<path d="M5 12.5l4.5 4.5L19 7.5" />
	{:else if name === 'bolt'}
		<path d="M13 2 4 14h7l-1 8 9-12h-7z" />
	{:else if name === 'frame'}
		<path d="M4 4h16v16H4zM4 9h16" />
	{:else if name === 'node'}
		<circle cx="12" cy="12" r="8" />
	{:else if name === 'diamond'}
		<path d="M12 3 21 12 12 21 3 12z" />
	{:else if name === 'tray'}
		<path d="M3 13h5l2 3h4l2-3h5M5 5h14l2 8v6H3v-6z" />
	{:else if name === 'plug'}
		<path d="M9 3v5M15 3v5M6 8h12v4a6 6 0 0 1-12 0zM12 18v3" />
	{:else if name === 'play'}
		<path d="M7 4.5v15l12-7.5z" />
	{:else if name === 'pause'}
		<path d="M8 5v14M16 5v14" />
	{:else if name === 'sound'}
		<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" />
	{:else if name === 'silent'}
		<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5" />
	{:else if name === 'sun'}
		<circle cx="12" cy="12" r="4" />
		<path
			d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.5 1.5M16.9 16.9l1.5 1.5M5.6 18.4l1.5-1.5M16.9 7.1l1.5-1.5"
		/>
	{:else if name === 'moon'}
		<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z" />
	{:else if name === 'expand'}
		<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" />
	{:else if name === 'shrink'}
		<path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5" />
	{:else if name === 'cube'}
		<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9" />
	{/if}
</svg>
