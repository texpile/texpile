<script lang="ts">
	// Over one PDF view: the Comment button at a selection, the composer, and the open thread's card
	import { MessageSquare } from '@lucide/svelte';
	import CommentCard from '$lib/comments/rail/CommentCard.svelte';
	import CommentComposerCard from '$lib/comments/rail/CommentComposerCard.svelte';
	import { tip } from '$lib/components/tooltip.svelte';
	import type { ContextMenuItem } from '$lib/menus/contextMenu.svelte';
	import { m } from '$lib/paraglide/messages';
	import type { PDFViewerCore } from '$lib/pdf-view/pdf-viewer/PDFViewerCore';
	import { untrack } from 'svelte';
	import type { PdfCommentsHost } from '../pdfCommentsHost.svelte';
	import { CARD_WIDTH, cardSpot } from './cardSpot';
	import { PENDING, PdfCommentSession } from './pdfCommentSession.svelte';

	type Props = { host: PdfCommentsHost; viewer: PDFViewerCore };
	const props: Props = $props();

	const session = untrack(() => new PdfCommentSession(props.host, props.viewer));
	const comments = $derived(props.host.comments);

	let pane = $state<HTMLElement | null>(null);
	let paneWidth = $state(0);
	let paneHeight = $state(0);
	let cardHeight = $state(0);

	$effect(() => () => session.destroy());
	$effect(() => session.follow(props.host.threads));
	$effect(() => session.paint());

	const shown = $derived(session.writing ? PENDING : session.thread?.id);
	const spot = $derived.by(() => {
		if (!pane || !shown || !paneWidth) return null;
		const marks = session.marksIn(shown, pane.getBoundingClientRect());
		return marks && cardSpot(marks, cardHeight, { width: paneWidth, height: paneHeight });
	});
	const button = $derived.by(() => {
		void session.moved;
		if (!pane || !session.button || !paneWidth) return null;
		const { left, top } = pane.getBoundingClientRect();
		return { left: Math.min(session.button.right - left + 4, paneWidth - 34), top: Math.max(4, session.button.bottom - top + 4) };
	});

	// a press outside the card puts it away, unless something is written in it
	function onPress(event: PointerEvent) {
		if (!shown || event.composedPath().includes(pane!)) return;
		if ([...pane!.querySelectorAll('textarea')].some((box) => box.value.trim())) return;
		session.cancel();
		// the click that follows opens the thread it lands on
		session.closeThread();
	}
	$effect(() => {
		const win = pane?.ownerDocument.defaultView;
		win?.addEventListener('pointerdown', onPress, true);
		return () => win?.removeEventListener('pointerdown', onPress, true);
	});

	/** the menu's Comment, on the selection or on what is under the pointer */
	export function menuItems(event: MouseEvent): ContextMenuItem[] {
		if (!event.composedPath().includes(props.viewer.container)) return [];
		const target = session.targetAt(event.clientX, event.clientY);
		return target ? [{ label: m.comments_add(), icon: MessageSquare, onclick: () => void session.begin(target) }] : [];
	}
</script>

<div
	bind:this={pane}
	bind:clientWidth={paneWidth}
	bind:clientHeight={paneHeight}
	class="pointer-events-none absolute inset-0 z-10 overflow-hidden"
	role="presentation"
	onkeydown={(e) => {
		if (e.key === 'Escape' && !session.writing) session.closeThread();
	}}
>
	{#if button}
		<button
			class="cm-comment-add pointer-events-auto absolute"
			style:left="{button.left}px"
			style:top="{button.top}px"
			aria-label={m.comments_add()}
			use:tip={m.comments_add()}
			onmousedown={(e) => {
				e.preventDefault();
				session.beginOnSelection();
			}}
		>
			<MessageSquare size={16} />
		</button>
	{/if}
	{#if shown}
		<div
			class="pointer-events-auto absolute"
			class:invisible={!spot}
			style:left="{spot?.left ?? 0}px"
			style:top="{spot?.top ?? 0}px"
			style:width="{CARD_WIDTH}px"
		>
			{#if session.writing?.state === 'writing'}
				<CommentComposerCard
					quote={session.writing.source.anchor.quote}
					top={0}
					onSubmit={(body) => void session.submit(body)}
					onCancel={() => session.cancel()}
					onSize={(h) => (cardHeight = h)}
				/>
			{:else if session.writing}
				<div
					class="comment-card comment-card-pending bg-surface-50-950 border-surface-200-800 rounded-container border text-xs {session
						.writing.state === 'finding'
						? 'reveal-late'
						: ''}"
					style="top: 0"
					role="status"
					bind:offsetHeight={cardHeight}
				>
					{session.writing.state === 'finding'
						? m.pdfcomment_finding()
						: session.writing.why === 'changed'
							? m.pdfcomment_changed()
							: m.pdfcomment_unknown()}
				</div>
			{:else if session.thread}
				{@const thread = session.thread}
				<CommentCard
					{thread}
					selected
					top={0}
					onSelect={() => {}}
					onResolve={() => {
						void comments.setResolved(thread, true);
						session.closeThread();
					}}
					onAccept={() => {}}
					onReject={() => {}}
					onReply={(t, body) => comments.reply(t, body)}
					onEditMessage={(message, body) => void comments.editMessage(message, body)}
					onDeleteMessage={(t, message) => void comments.removeMessage(t, message)}
					onSize={(h) => (cardHeight = h)}
				/>
			{/if}
		</div>
	{/if}
</div>
