<script lang="ts">
	// One message. The reader's sits apart at the right; the agent's (Markdown) and the error a turn ended with are
	// plain text. No avatar and no name: whose it is shows by where it sits, as in other chats
	import { CircleAlert } from '@lucide/svelte';
	import { renderMarkdown } from '../../agentMarkdown';
	import AgentFilePill from '../AgentFilePill.svelte';
	import { imageUrl } from '../../attach/pastedImages';
	import { previewedImage } from '../AgentImagePreview.svelte';
	import { tip } from '$lib/components/tooltip.svelte';
	import { m } from '$lib/paraglide/messages';
	import type { Attached, PastedImage } from '../../agentPanel.types';

	type Props = { kind: 'user' | 'agent' | 'error'; text: string; attached?: Attached | null; images?: PastedImage[] };
	const props: Props = $props();
	const html = $derived(props.kind === 'agent' ? renderMarkdown(props.text) : '');
</script>

{#if props.kind === 'user'}
	<!-- what it went with above it, as chats show what was attached -->
	<div class="ml-auto flex max-w-[85%] flex-col items-end gap-1">
		{#if props.attached}<AgentFilePill attached={props.attached} />{/if}
		{#if props.images?.length}
			<div class="flex flex-wrap justify-end gap-1">
				{#each props.images as image, i (i)}
					<button
						type="button"
						class="cursor-zoom-in"
						use:tip={m.agent_panel_image_preview()}
						onclick={() => (previewedImage.current = image)}
					>
						<img
							src={imageUrl(image)}
							alt={m.agent_panel_image()}
							class="border-surface-200-800 rounded-container max-h-32 max-w-full border object-contain"
						/>
					</button>
				{/each}
			</div>
		{/if}
		{#if props.text.trim()}
			<p class="bg-surface-100-900 rounded-container px-3 py-1.5 text-base leading-relaxed break-words whitespace-pre-wrap">{props.text}</p>
		{/if}
	</div>
{:else if props.kind === 'agent'}
	<!-- eslint-disable-next-line svelte/no-at-html-tags -- markdown-it with html off: the agent's own HTML stays text -->
	<div class="agent-markdown text-base leading-relaxed break-words">{@html html}</div>
{:else}
	<p class="text-error-ink flex gap-1.5 text-base leading-relaxed break-words whitespace-pre-wrap">
		<CircleAlert class="mt-1 size-4 shrink-0" /><span class="min-w-0">{props.text}</span>
	</p>
{/if}

<style>
	.agent-markdown :global(p) {
		margin: 0.15rem 0 0.35rem;
	}
	.agent-markdown :global(:is(ul, ol)) {
		margin: 0.15rem 0 0.35rem;
		padding-inline-start: 1.25rem;
		list-style: revert;
	}
	.agent-markdown :global(code) {
		font-family: var(--font-mono, ui-monospace, monospace);
		font-size: 0.85em;
		padding: 0 0.25rem;
		border-radius: var(--radius-base);
		background-color: color-mix(in oklab, currentColor 10%, transparent);
	}
	.agent-markdown :global(pre) {
		margin: 0.25rem 0 0.5rem;
		padding: 0.5rem 0.75rem;
		overflow-x: auto;
		border-radius: var(--radius-base);
		background-color: color-mix(in oklab, currentColor 7%, transparent);
	}
	.agent-markdown :global(pre code) {
		padding: 0;
		background: none;
	}
	/* mathlive's sheet makes formulas unselectable, for the editor's own field */
	.agent-markdown :global(.ML__latex) {
		-webkit-user-select: text;
		user-select: text;
	}
	.agent-markdown :global(.ML__latex *::selection) {
		background-color: transparent;
	}
	/* an inline formula as tall as its line, so its tint lines up with the selected words beside it */
	.agent-markdown :global(.agent-math) {
		display: inline-block;
	}
	/* skeleton's ::selection color */
	.agent-markdown :global(:is(.agent-math.agent-math-selected, .agent-math-block.agent-math-selected .ML__latex)) {
		background-color: color-mix(in oklab, light-dark(var(--color-brand-light), var(--color-brand-dark)) 50%, transparent);
	}
	.agent-markdown :global(.agent-math-block) {
		margin: 0.25rem 0 0.5rem;
		overflow-x: auto;
		text-align: center;
	}
	.agent-markdown :global(.agent-math-block .ML__latex) {
		display: inline-block;
	}
	.agent-markdown :global(.agent-math-failed) {
		font-family: var(--font-mono, ui-monospace, monospace);
		font-size: 0.85em;
	}
	.agent-markdown :global(.agent-table) {
		margin: 0.25rem 0 0.5rem;
		overflow-x: auto;
	}
	.agent-markdown :global(table) {
		border-collapse: collapse;
	}
	.agent-markdown :global(:is(th, td)) {
		padding: 0.25rem 0.6rem;
		border: 1px solid color-mix(in oklab, currentColor 18%, transparent);
		text-align: start;
		vertical-align: top;
	}
	.agent-markdown :global(th) {
		font-weight: 600;
		background-color: color-mix(in oklab, currentColor 7%, transparent);
	}
</style>
