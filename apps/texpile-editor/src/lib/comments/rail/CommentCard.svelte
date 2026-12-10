<script lang="ts">
	// One thread in the margin, always the whole of it: every message and the reply box, the same
	import { tip } from '$lib/components/tooltip.svelte';
	import { Check, X } from '@lucide/svelte';
	import CommentThreadConversation from '$lib/comments/CommentThreadConversation.svelte';
	import type { CommentMessage, CommentThread } from '$lib/comments/log';
	import { isOpenSuggestion } from '$lib/comments/suggest';
	import { sized } from './sized';
	import { m } from '$lib/paraglide/messages';
	import { closeCard } from './cardClose';

	let {
		thread,
		selected,
		unsure = false,
		hovered = false,
		top,
		onSelect,
		onResolve,
		onAccept,
		onReject,
		onReply,
		onEditMessage,
		onDeleteMessage,
		onSize
	}: {
		thread: CommentThread;
		selected: boolean;
		unsure?: boolean;
		hovered?: boolean;
		top: number;
		onSelect: () => void;
		onResolve: () => void;
		onAccept: () => void;
		onReject: () => void;
		onReply: (thread: CommentThread, body: string) => Promise<string | null> | void;
		onEditMessage: (message: CommentMessage, body: string) => void;
		onDeleteMessage: (thread: CommentThread, message: CommentMessage) => void;
		onSize: (height: number) => void;
	} = $props();

	// only an Accept or a Reject animates: a card that scrolls out of the rail just goes
	let decided = false;
</script>

<!-- svelte-ignore a11y_no_static_element_interactions a11y_click_events_have_key_events -->
<div
	class="comment-card bg-surface-50-950 border-surface-200-800 rounded-container border text-xs {selected
		? 'comment-card-selected'
		: ''} {hovered ? 'comment-card-hovered' : ''}"
	style="top: {top}px"
	data-thread={thread.id}
	use:sized={onSize}
	out:closeCard={() => decided}
	onclick={(e) => {
		if ((e.target as HTMLElement).closest('button, textarea, input, a')) return;
		onSelect();
	}}
>
	<CommentThreadConversation
		dense
		{thread}
		fileGone={false}
		lost={false}
		hidden={false}
		{unsure}
		{onReply}
		{onEditMessage}
		{onDeleteMessage}
	>
		{#snippet footer()}
			{#if isOpenSuggestion(thread)}
				<button
					class="text-muted hover:preset-tonal rounded-base flex h-7 w-7 shrink-0 items-center justify-center"
					use:tip={m.suggestmode_accept()}
					aria-label={m.suggestmode_accept()}
					onclick={() => {
						decided = true;
						onAccept();
					}}
				>
					<Check class="size-4" />
				</button>
				<button
					class="text-muted hover:preset-tonal rounded-base flex h-7 w-7 shrink-0 items-center justify-center"
					use:tip={m.suggestmode_reject()}
					aria-label={m.suggestmode_reject()}
					onclick={() => {
						decided = true;
						onReject();
					}}
				>
					<X class="size-4" />
				</button>
			{:else}
				<button
					class="text-muted hover:preset-tonal rounded-base flex h-7 w-7 shrink-0 items-center justify-center"
					use:tip={m.comments_resolve()}
					aria-label={m.comments_resolve()}
					onclick={onResolve}
				>
					<Check class="size-4" />
				</button>
			{/if}
		{/snippet}
	</CommentThreadConversation>
</div>
