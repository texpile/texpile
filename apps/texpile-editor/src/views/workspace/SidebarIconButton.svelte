<script lang="ts" module>
	import type { FilePlus } from '@lucide/svelte';

	// `active` is the view-toggle state the icon shows as a tint.
	// count: drawn on the icon, as VS Code badges Source Control's with its changed files
	export type SidebarAction = {
		key: string;
		icon: typeof FilePlus;
		label: string;
		title?: string;
		active?: boolean;
		count?: number;
		run: () => void;
	};
</script>

<script lang="ts">
	// one of the sidebar header's icons that open a view; the demo has neither view, so its icons are grayed
	import { tip, unavailableTip } from '$lib/components/tooltip.svelte';
	import { inDemo } from '$lib/demo/inDemo';
	import { m } from '$lib/paraglide/messages';

	const props: { action: Omit<SidebarAction, 'key'> } = $props();
	const { icon: Icon, label, title, active = false, count = 0, run } = $derived(props.action);

	const counted = $derived(count === 1 ? m.vcs_badge_changes_one() : count ? m.vcs_badge_changes({ count }) : '');
</script>

{#if inDemo}
	<!-- aria-disabled because a disabled button takes no hover to show the reason -->
	<button
		class="btn-icon btn-icon-xs cursor-default opacity-40"
		aria-disabled="true"
		aria-label={label}
		use:unavailableTip={m.demo_needs_desktop()}
	>
		<Icon class="size-4" />
	</button>
{:else}
	<button
		class="btn-icon btn-icon-xs relative {active ? 'text-primary-ink' : 'hover:preset-tonal'}"
		use:tip={counted ? `${title ?? label} - ${counted}` : (title ?? label)}
		aria-label={counted ? `${label}, ${counted}` : label}
		onclick={run}
	>
		<Icon class="size-4" />
		{#if count}
			<span
				class="bg-primary-500 text-primary-contrast-500 pointer-events-none absolute -top-1 -right-1 min-w-3.5 rounded-full px-0.5 text-center text-[9px] leading-3.5 font-semibold tabular-nums"
				aria-hidden="true">{count > 99 ? '99+' : count}</span
			>
		{/if}
	</button>
{/if}
