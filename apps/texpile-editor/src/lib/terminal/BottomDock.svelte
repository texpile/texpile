<script lang="ts">
	// The bottom dock: a Terminal/Problems tab strip over the shell instances. Owns the multi-
	// terminal state (VS Code-style: one shown, the rest kept mounted so their shells persist).
	// The parent owns only the dock's height/visibility (they drive its grid layout).
	import { tip } from '$lib/components/tooltip.svelte';
	import ProblemsPanel from '$lib/problems/ui/ProblemsPanel.svelte';
	import { problemsView } from '$lib/problems/problemsStore.svelte';
	import CommentsPanel from '$lib/comments/CommentsPanel.svelte';
	import type { CommentMessage, CommentThread } from '$lib/comments/log';
	import { m } from '$lib/paraglide/messages';
	import { TerminalShells } from './terminalShells.svelte';
	import type { DockView } from './dockView';
	import DockTabCount from './DockTabCount.svelte';
	import AgentPanel from '$lib/ai/agentPanel/ui/AgentPanel.svelte';
	import AgentStripControls from '$lib/ai/agentPanel/ui/strip/AgentStripControls.svelte';
	import { agentSession } from '$lib/ai/agentPanel/agentSession.svelte';
	import { agentUnavailable } from '$lib/ai/agentPanel/agentAvailability';
	import { aiTurnedOff } from '$lib/ai/agent/aiAgent.svelte';
	import { agentInSide, agentSide } from '$lib/ai/agentPanel/side/agentSide.svelte';
	import { SquareTerminal, ChevronDown, Check, Trash2, Plus, X, FoldHorizontal, UnfoldHorizontal, PanelRight } from '@lucide/svelte';

	let {
		cwd,
		view = $bindable<DockView>('terminal'),
		pdfPaneOpen = false,
		shrink = false,
		terminalEnabled = true,
		onToggleShrink,
		onClose,
		onProblemJump,
		comments = [],
		commentFile = null,
		commentsOrphaned = new Set<string>(),
		commentsWeak = new Set<string>(),
		commentsNotVisible = new Set<string>(),
		commentFilesPresent = null,
		commentSelected = null,
		onCommentOpen = () => {},
		onCommentReply = () => {},
		onCommentResolve = () => {},
		onCommentEditMessage = () => {},
		onCommentDeleteMessage = () => {},
		commentBeside = new Set<string>(),
		onCommentAttach
	}: {
		cwd: string;
		view?: DockView;
		pdfPaneOpen?: boolean;
		shrink?: boolean;
		/** false for guests: no shells, the dock is a Problems panel only. */
		terminalEnabled?: boolean;
		onToggleShrink: () => void;
		onClose: () => void;
		onProblemJump: (file: string, line: number, selectText?: string) => void;
		/** review threads for the whole workspace; see CommentsPanel */
		comments?: CommentThread[];
		commentFile?: string | null;
		commentsOrphaned?: Set<string>;
		commentsWeak?: Set<string>;
		commentsNotVisible?: Set<string>;
		commentFilesPresent?: Set<string> | null;
		commentSelected?: string | null;
		onCommentOpen?: (thread: CommentThread) => void;
		onCommentReply?: (thread: CommentThread, body: string) => Promise<string | null> | void;
		onCommentResolve?: (thread: CommentThread, resolved: boolean) => void;
		onCommentEditMessage?: (message: CommentMessage, body: string) => void;
		onCommentDeleteMessage?: (thread: CommentThread, message: CommentMessage) => void;
		commentBeside?: Set<string>;
		onCommentAttach?: (thread: CommentThread) => void;
	} = $props();

	const openComments = $derived(comments.filter((c) => !c.resolved).length);
	// there until turned off; where the agent cannot run (a guest, the browser, a lone file) the tab says why
	const agentOn = $derived(!aiTurnedOff() && !agentInSide());
	const agentBlocked = $derived(agentUnavailable());
	// once opened it stays up behind the other tabs, so a message half written is still there on the way back
	let agentOpened = $state(false);
	// turned off from Preferences in any window, or moved to the side panel: the tab goes
	$effect(() => {
		if (!agentOn && view === 'agent') view = terminalEnabled ? 'terminal' : 'problems';
		if (!agentOn) agentOpened = false;
		else if (view === 'agent') agentOpened = true;
	});

	function showAgent(): void {
		if (agentInSide()) agentSide.setOpen(true);
		else view = 'agent';
	}

	// shells (roster, compile shell, run/reset plumbing) live in terminalShells.svelte.ts
	const shells = new TerminalShells(() => onClose());
	let menuOpen = $state(false);

	// Terminal drags in @xterm/* + css, so it loads when the dock first mounts, not at boot
	let TerminalComp = $state<typeof import('./Terminal.svelte').default | null>(null);

	// No shell is created here. The dock mounts for several reasons that are not "the user wants a
	// terminal": a compile opens it to show output, and so does jumping to Problems. Creating one on
	// mount meant a plain Compile put a shell named Terminal 1 next to the Compile tab, which the
	// user never asked for and then has to close. Whoever opens the dock ON PURPOSE calls
	// ensureTerminal() instead.
	// Mount-time read on purpose: a dock is host (shells) or guest (problems-only) for life.
	// svelte-ignore state_referenced_locally
	if (terminalEnabled) {
		import('./Terminal.svelte').then(
			(mod) => (TerminalComp = mod.default),
			(e) => console.error('Failed to load terminal chunk:', e)
		);
	} else if (view === 'terminal') view = 'problems';

	// parent API (via bind:this)
	/** run a command on the dedicated compile shell (never one the user is working in). */
	export function runCommand(cmd: string, onDone?: (output: string) => void, onFail?: (error: string) => void): void {
		if (terminalEnabled) shells.runCommand(cmd, onDone, onFail);
		else onFail?.(m.terminal_error_failed_start());
	}
	/** folder changed: drop the old cwd's shells (see TerminalShells.reset). */
	export function reset(): void {
		shells.reset();
	}
	export function refit(): void {
		shells.refit();
	}
	export function focusActive(): void {
		shells.focusActive();
	}
	export function addTerminal(): void {
		add();
	}
	/** the user opened the terminal on purpose: give them a shell if they have none yet */
	export function ensureTerminal(): void {
		if (terminalEnabled) shells.ensure();
	}
	/** Ctrl-C the running compile (see TerminalShells.interrupt). */
	export function interrupt(): void {
		shells.interrupt();
	}
	function add(): void {
		shells.add();
		menuOpen = false;
	}
	function select(id: number): void {
		shells.select(id);
		menuOpen = false;
	}
</script>

<!-- unselected tabs are muted, the controls full strength, as in the editor's tab bar -->
<div class="bg-surface-100-900 @container/dock flex h-8 shrink-0 items-center gap-2 px-2 text-xs">
	<!-- The tabs scroll and the actions never shrink. Both sides used to be shrinkable, so a narrow
	     dock squeezed each group below its content and the two drew on top of each other - which is
	     what a dock beside an open PDF preview does routinely. toolbar-hscroll hides the bar; there
	     is no room for one in an h-8 strip, and the format toolbar already scrolls this way.

	     Scrolling is the LAST resort though: a tab that has scrolled out of view is a tab nobody
	     knows exists, and Comments was going first. So the strip is a @container and the terminal
	     name below drops out before the tabs are squeezed - see there. -->
	<div class="toolbar-hscroll flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
		{#if terminalEnabled}
			<button
				class="rounded-base shrink-0 px-2 py-1 whitespace-nowrap {view === 'terminal' ? 'preset-tonal' : 'text-muted hover:preset-tonal'}"
				onclick={() => {
					view = 'terminal';
					shells.ensure(); // a fresh shell if the last one was killed, so the pane is never empty
				}}
			>
				{m.wsview_terminal_label()}
			</button>
		{/if}
		<button
			class="rounded-base flex shrink-0 items-center gap-1 px-2 py-1 whitespace-nowrap {view === 'problems'
				? 'preset-tonal'
				: 'text-muted hover:preset-tonal'}"
			onclick={() => (view = 'problems')}
		>
			{m.wsview_problems_label()}
			{#if problemsView.counts.error > 0}
				<DockTabCount count={problemsView.counts.error} tone="error" />
			{:else if problemsView.counts.warning > 0}
				<DockTabCount count={problemsView.counts.warning} tone="warning" />
			{/if}
		</button>
		<!-- always present, not only once a thread exists: a tab that appears when there is something
			     in it is a tab nobody finds in the document they actually want to comment on -->
		<button
			class="rounded-base flex shrink-0 items-center gap-1 px-2 py-1 whitespace-nowrap {view === 'comments'
				? 'preset-tonal'
				: 'text-muted hover:preset-tonal'}"
			onclick={() => (view = 'comments')}
		>
			{m.wsview_comments_label()}
			{#if openComments > 0}
				<DockTabCount count={openComments} tone="primary" />
			{/if}
		</button>
		{#if agentOn}
			<!-- grayed where it cannot run; it still opens, to say why -->
			<button
				class="rounded-base flex shrink-0 items-center gap-1 px-2 py-1 whitespace-nowrap {view === 'agent' && !agentBlocked
					? 'preset-tonal'
					: view === 'agent'
						? 'preset-tonal text-muted'
						: 'text-muted hover:preset-tonal'}"
				onclick={() => (view = 'agent')}
			>
				{m.agent_panel_tab()}
				<!-- a count only while it waits on the reader, as Problems shows one only when there is a problem -->
				{#if agentSession.asks.length > 0}
					<DockTabCount count={agentSession.asks.length} tone="warning" />
				{/if}
			</button>
		{/if}
	</div>
	<div class="flex shrink-0 items-center gap-0.5">
		{#if view === 'terminal'}
			<div class="relative">
				<button class="hover:preset-tonal rounded-base flex max-w-40 items-center gap-1.5 px-2 py-1" onclick={() => (menuOpen = !menuOpen)}>
					<SquareTerminal class="size-3.5 shrink-0" />
					<!-- The first thing to go when the dock narrows, and the right thing: it is the only
					     label up here that is redundant. The icon still says terminal, the chevron still
					     opens the list, and that list names every shell with a tick on the active one -
					     whereas a tab that has scrolled away tells you nothing. 30rem is the width where
					     all three tabs plus the full action row stop fitting, with slack for the longer
					     German and Chinese labels. -->
					<span class="truncate font-medium @max-[30rem]:hidden"
						>{shells.terminals.find((t) => t.id === shells.activeTermId)?.title ?? m.wsview_terminal_label()}</span
					>
					<ChevronDown class="size-3 shrink-0" />
				</button>
				{#if menuOpen}
					<button class="fixed inset-0 z-40 cursor-default" aria-label={m.wsview_close_menu_aria()} onclick={() => (menuOpen = false)}
					></button>
					<div
						class="bg-surface-50-950 border-surface-300-700 card absolute right-0 bottom-full z-50 mb-1 min-w-52 overflow-hidden border py-1 shadow-lg"
					>
						{#each shells.terminals as t (t.id)}
							<div class="hover:preset-tonal-surface flex items-center">
								<button class="flex flex-1 items-center gap-2 px-2.5 py-1.5 text-left" onclick={() => select(t.id)}>
									<Check class="size-3.5 {t.id === shells.activeTermId ? '' : 'invisible'}" />
									<span class="truncate">{t.title}</span>
								</button>
								<button
									class="btn-icon btn-icon-xs hover:preset-tonal hover:text-error-ink mr-1"
									use:tip={m.wsview_kill_terminal()}
									aria-label={m.wsview_kill_terminal()}
									onclick={() => shells.kill(t.id)}
								>
									<Trash2 class="size-3.5" />
								</button>
							</div>
						{/each}
						<!-- the rule and its margin separate this from the terminal list above; with no terminals
						     there is nothing to separate it from and they just read as a gap at the top -->
						<button
							class="hover:preset-tonal flex w-full items-center gap-2 px-2.5 py-1.5 text-left {shells.terminals.length
								? 'border-surface-200-800 mt-1 border-t'
								: ''}"
							onclick={add}
						>
							<Plus class="size-3.5" />
							<span class="cap-center">{m.wsview_new_terminal()}</span>
						</button>
					</div>
				{/if}
			</div>
			<button
				class="btn-icon btn-icon-xs hover:preset-tonal"
				use:tip={m.wsview_new_terminal()}
				aria-label={m.wsview_new_terminal()}
				onclick={add}
			>
				<Plus class="size-3.5" />
			</button>
			<button
				class="btn-icon btn-icon-xs hover:preset-tonal hover:text-error-ink"
				use:tip={m.wsview_kill_terminal()}
				aria-label={m.wsview_kill_terminal()}
				onclick={() => shells.activeTermId != null && shells.kill(shells.activeTermId)}
			>
				<Trash2 class="size-3.5" />
			</button>
		{/if}
		{#if view === 'agent'}
			<AgentStripControls disabled={!!agentBlocked} />
			{#if !agentBlocked}
				<button
					class="btn-icon btn-icon-xs hover:preset-tonal"
					use:tip={m.agent_side_to_side()}
					aria-label={m.agent_side_to_side()}
					onclick={() => {
						agentSide.moveTo('side');
						onClose();
					}}
				>
					<PanelRight class="size-3.5" />
				</button>
			{/if}
		{/if}
		{#if pdfPaneOpen}
			<button
				class="btn-icon btn-icon-xs hover:preset-tonal"
				use:tip={shrink ? m.wsview_expand_panel_title() : m.wsview_shrink_panel_title()}
				aria-label={shrink ? m.wsview_expand_panel_aria() : m.wsview_shrink_panel_aria()}
				onclick={onToggleShrink}
			>
				{#if shrink}<UnfoldHorizontal class="size-3.5" />{:else}<FoldHorizontal class="size-3.5" />{/if}
			</button>
		{/if}
		<button
			class="btn-icon btn-icon-xs hover:preset-tonal"
			use:tip={m.wsview_hide_panel()}
			aria-label={m.wsview_hide_panel()}
			onclick={onClose}
		>
			<X class="size-3.5" />
		</button>
	</div>
</div>
<!-- all terminals stay mounted (shells persist); only the active one is shown -->
<div class="relative min-h-0 flex-1">
	{#if view === 'problems'}
		<div class="bg-surface-50-950 absolute inset-0 z-10 overflow-hidden">
			<ProblemsPanel root={cwd} onJump={onProblemJump} onShowAgent={showAgent} />
		</div>
	{:else if view === 'comments'}
		<div class="bg-surface-50-950 absolute inset-0 z-10 overflow-hidden">
			<CommentsPanel
				threads={comments}
				activeFile={commentFile}
				orphaned={commentsOrphaned}
				weak={commentsWeak}
				notVisible={commentsNotVisible}
				filesPresent={commentFilesPresent}
				selected={commentSelected}
				onOpen={onCommentOpen}
				onReply={onCommentReply}
				onResolve={onCommentResolve}
				onEditMessage={onCommentEditMessage}
				onDeleteMessage={onCommentDeleteMessage}
				beside={commentBeside}
				onAttach={onCommentAttach}
			/>
		</div>
	{/if}
	{#if agentOpened}
		<div class="bg-surface-50-950 absolute inset-0 z-10 overflow-hidden" class:hidden={view !== 'agent'}>
			<AgentPanel
				onOpenTerminal={() => {
					view = 'terminal';
					shells.ensure();
				}}
			/>
		</div>
	{/if}
	{#if TerminalComp}
		{#each shells.terminals as t (t.id)}
			<!-- a panel above covers the shell with the ground color, which a transparent window clears -->
			<div class="absolute inset-0" class:invisible={view !== 'terminal'} style={t.id === shells.activeTermId ? '' : 'display: none'}>
				<TerminalComp bind:this={shells.refs[t.id]} {cwd} />
			</div>
		{/each}
	{/if}
	{#if terminalEnabled && view === 'terminal' && shells.terminals.length === 0}
		<!-- the dock reopens without shells (a compile or a Problems jump is what left it visible) -->
		<div class="absolute inset-0 flex items-center justify-center">
			<button class="btn btn-xs preset-tonal flex items-center gap-1.5 text-xs" onclick={add}>
				<Plus class="size-3.5" />
				<span class="cap-center">{m.wsview_new_terminal()}</span>
			</button>
		</div>
	{/if}
</div>
