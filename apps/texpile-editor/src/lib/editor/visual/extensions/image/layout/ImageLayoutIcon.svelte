<script lang="ts">
	import type { ImageLayout } from './imageLayout';

	type ImageLayoutIconProps = { layout: ImageLayout; class?: string };
	const props: ImageLayoutIconProps = $props();
</script>

<svg
	class={props.class}
	viewBox="0 0 24 24"
	fill="none"
	stroke="currentColor"
	stroke-width="2"
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
>
	{#if props.layout === 'inText'}
		<path d="M3 4h18M15 15h6M3 20h18" />
		<rect x="3" y="8" width="9" height="7" rx="1" />
	{:else if props.layout === 'figure'}
		<rect x="5" y="3" width="14" height="11" rx="1" />
		<path d="M8 19h8" />
	{:else if props.layout === 'spanColumns'}
		<path d="M3 4h7M14 4h7M3 20h7M14 20h7" />
		<rect x="3" y="8" width="18" height="8" rx="1" />
	{:else}
		<rect x="3" y="4" width="8" height="10" rx="1" />
		<rect x="13" y="4" width="8" height="10" rx="1" />
		<path d="M7 19h10" />
	{/if}
</svg>
