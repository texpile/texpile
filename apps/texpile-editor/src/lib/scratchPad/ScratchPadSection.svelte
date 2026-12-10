<script lang="ts">
	import SidebarSectionHeader from '$lib/components/SidebarSectionHeader.svelte';
	import { foldSection, keepForFold } from '$lib/components/fold/sectionFold';
	import { tip } from '$lib/components/tooltip.svelte';
	import { layout, updateLayout } from '$lib/storage/layout';
	import { scratchPadText } from './scratchPadText.svelte';
	import { scratchPadLayout } from './scratchPadLayout.svelte';
	import { m } from '$lib/paraglide/messages';
	import { Eraser } from '@lucide/svelte';

	const open = $derived(layout.current.scratchPadOpen);
	let box = $state<HTMLTextAreaElement>();
	let section = $state<HTMLDivElement>();

	// through the editing commands, so Ctrl+Z brings the text back
	function clear(): void {
		if (!box) return;
		box.focus();
		box.select();
		document.execCommand('delete');
	}
</script>

{#if open}
	<!-- arrow keys resize when focused: the WAI-ARIA window-splitter pattern (role=separator + tabindex) -->
	<!-- eslint-disable-next-line svelte/valid-compile -->
	<div
		class="hover:bg-primary-wash active:bg-primary-flood relative z-20 -my-[3px] h-1.5 shrink-0 cursor-row-resize bg-transparent transition-colors"
		onmousedown={scratchPadLayout.startResize}
		onkeydown={scratchPadLayout.resizeByKey}
		role="separator"
		aria-orientation="horizontal"
		aria-label={m.scratch_pad_resize_aria()}
		tabindex="0"
	></div>
{/if}
<div bind:this={section} class="border-surface-200-800 flex min-h-0 shrink-0 flex-col border-t" style:max-height="60%">
	<SidebarSectionHeader
		title={m.scratch_pad_heading()}
		{open}
		onToggle={() => foldSection(section, !open, () => updateLayout({ scratchPadOpen: !open }))}
	>
		{#snippet actions()}
			<!-- grayed while empty rather than hidden (Louis) -->
			<button
				class="btn-icon btn-icon-xs hover:preset-tonal"
				use:tip={m.scratch_pad_clear()}
				aria-label={m.scratch_pad_clear()}
				disabled={!scratchPadText.text}
				onclick={clear}
			>
				<Eraser class="size-3.5" />
			</button>
		{/snippet}
	</SidebarSectionHeader>
	{#if open}
		<textarea
			bind:this={box}
			out:keepForFold
			class="placeholder:text-faint scroll-inset-r min-h-0 w-full resize-none bg-transparent py-1.5 pr-2 pl-3 text-sm outline-none selection:bg-(--editor-selection) focus:ring-0 in-data-folding:overflow-hidden"
			style:height="{scratchPadLayout.height}px"
			spellcheck="false"
			placeholder={m.scratch_pad_placeholder()}
			aria-label={m.scratch_pad_heading()}
			{@attach scratchPadText.attach}
			oninput={(e) => scratchPadText.typed(e.currentTarget.value)}></textarea>
	{/if}
</div>
