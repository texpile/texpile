<script lang="ts">
	import { withKeyLabel } from '$lib/keybindings/keybindings.svelte';
	// The project's controls, on the preview's bar or in the title bar without one: suggest mode, comments, Problems
	// and the compile / preview controls. Each editor's own sit on its tab strip (EditorStripControls).
	import { tip } from '$lib/components/tooltip.svelte';
	import { openWorkspaceForFile } from '$lib/workspace/openWorkspace';
	import { fileMode } from '$lib/workspace/fileMode.svelte';
	import { latexLiveMode } from '$lib/workspace/projectConfigSync.svelte';
	import ProblemsIndicator from '$lib/problems/ui/ProblemsIndicator.svelte';
	import CompileButton, { COMPILE_TONE } from '$lib/preview/CompileButton.svelte';
	import BrowserEngineMenu from '$lib/browserTex/engine/BrowserEngineMenu.svelte';
	import { isTypst, mainOfProject } from '$lib/collab/compile/browserCompile.svelte';
	import CompileOptionsMenu from './CompileOptionsMenu.svelte';
	import { AnchoredMenu } from '$lib/pdf-view/anchoredMenu.svelte';
	import type { Component, ComponentProps } from 'svelte';
	import { m } from '$lib/paraglide/messages';
	import EditModePicker from './EditModePicker.svelte';
	import { titleBarLayout } from '$lib/chrome/titleBarLayout.svelte';
	import OpenAgentButton from '$lib/ai/agentPanel/ui/OpenAgentButton.svelte';
	import type { CompileProgress } from '$lib/preview/waiting/compileProgress.svelte';
	import { texLiveInstaller } from '$lib/modals/window/toolchain/install/texLiveInstall.svelte';
	import { texLiveStepText } from '$lib/modals/window/toolchain/install/texLiveInstallText';
	import { askForProgram } from '$lib/modals/window/missingProgram/missingProgram.svelte';
	import { engineRows } from '$lib/modals/window/missingProgram/typesetterStatus.svelte';
	import { effectiveCompileFormat, mainFile } from '$lib/workspace/workspaceStore';
	import { getLocale } from '$lib/paraglide/runtime';
	import type { DocumentControlsPart } from '$lib/preview/documentControls.svelte';
	import { ArrowRight, Download, Square, Play, ChevronDown, ShieldQuestion, MessageSquare, FolderOpen, PanelRight } from '@lucide/svelte';

	type Props = {
		loadedPath: string | null;
		guest: boolean;
		terminalAvailable: boolean;
		compiling: boolean;
		/** a compile in the browser, whose button says how far it is */
		browserProgress?: CompileProgress;
		/** the preview pane is (or is about to be) a Typst live preview; see WorkspaceView */
		typstPreviewWanted: boolean;
		/** guest only: the host streams its live Typst preview, so there is no compile to request */
		guestTypstOffered?: boolean;
		pdfPaneOpen: boolean;
		draftPaused: boolean;
		typstPaused?: boolean;
		onPauseTypst?: () => void;
		onResumeTypst?: () => void;
		onStopCompile: () => void;
		onPauseDraft: () => void;
		onResumeDraft: () => void;
		onCompile: () => void;
		/** the project asks for an unaccepted compile command; the slot shows blocked (see runCompile) */
		commandPending?: boolean;
		/** guest only: ask the host to compile (it owns the toolchain). Absent in a shared project, which no one hosts */
		onRequestCompile?: () => void;
		/** guest only: the host is compiling, so the request becomes a stop */
		hostCompiling?: boolean;
		/** web guest with the host away: Compile runs in the browser */
		guestCompilesHere?: boolean;
		onRequestCompileStop?: () => void;
		onConfigureCompile: () => void;
		onCompileFromScratch: () => void;
		onCleanAux: () => void;
		/** latexmk only, and only while Compile runs the shell command (CompilePipeline decides) */
		latexmkActionsAvailable?: boolean;
		onShowOutput: () => void;
		outputAvailable?: boolean;
		onShowProblems: () => void;
		/** open review threads in the project; 0 hides the badge, like a clean compile hides Problems */
		commentCount?: number;
		onShowComments?: () => void;
		/** given where the window has a Bottom Panel */
		onShowAgent?: () => void;
		editModeName?: 'editing' | 'suggesting' | 'viewing';
		onPickMode?: (mode: 'editing' | 'suggesting' | 'viewing') => void;
		onTogglePdf: () => void;
		/**
		 * One-shot sync of the preview to the caret, shown ONLY while the preview is popped out
		 * into its own window: docked, the chip on the pane divider is that button, and it leaves
		 * with the pane. Null hides it.
		 */
		onSyncToCursor?: (() => void) | null;
		/** flavors the sync button's tooltip: live preview wording vs SyncTeX wording */
		syncTargetsPreview?: boolean;
		/** in the title bar: icons at the bar's height, no boxes round the counters */
		compact?: boolean;
		part?: DocumentControlsPart;
	};
	let {
		loadedPath,
		guest,
		terminalAvailable,
		compiling,
		browserProgress,
		typstPreviewWanted,
		guestTypstOffered = false,
		pdfPaneOpen,
		draftPaused,
		typstPaused = false,
		onPauseTypst = () => {},
		onResumeTypst = () => {},
		onStopCompile,
		onPauseDraft,
		onResumeDraft,
		onCompile,
		commandPending = false,
		onRequestCompile,
		hostCompiling = false,
		guestCompilesHere = false,
		onRequestCompileStop = () => {},
		onConfigureCompile,
		onCompileFromScratch,
		onCleanAux,
		latexmkActionsAvailable = false,
		onShowOutput,
		outputAvailable = false,
		onShowProblems,
		commentCount = 0,
		onShowComments = () => {},
		onShowAgent,
		editModeName = 'editing',
		onPickMode,
		onTogglePdf,
		onSyncToCursor = null,
		syncTargetsPreview = false,
		compact = false,
		part = 'all'
	}: Props = $props();
	const withCompile = $derived(part !== 'rest');
	const withRest = $derived(part !== 'compile');
	const quiet = $derived(
		compact
			? 'btn btn-xs h-[22px] px-1.5 hover:preset-tonal'
			: 'btn btn-xs preset-outlined-surface-200-800 bg-surface-50-950 hover:preset-tonal h-7'
	);
	const solid = $derived(compact ? 'h-[22px] px-1.5' : 'h-7');
	// with the preview closed, Compile's one job is showing the PDF, so the title bar names that instead
	const showPdf = $derived(compact && !pdfPaneOpen && !fileMode.current);

	// Typst has the one compiler
	const browserTypst = $derived(guestCompilesHere && isTypst(mainOfProject()));

	// fixed to the chevron: hung inside the PDF bar, the bar clipped it out of sight
	const compileMenu = new AnchoredMenu('start');

	// Typst's Preview replaces Compile the way LaTeX's live mode does: same slot, same states.
	// Driven by the same flag the preview pane branches on - sticky across tabs - so the green
	// Live button does not flip back to Compile when a .bib or an image has focus.
	const typstLive = $derived(typstPreviewWanted);

	function percent(share: number): string {
		return new Intl.NumberFormat(getLocale(), { style: 'percent' }).format(share);
	}
	// the words would widen the button in every state, so a download is its icon and the percentage alone
	const browserStep = $derived(browserProgress?.started.at(-1)?.step);
	const downloading = $derived(browserStep === 'download' || browserStep === 'install');
	const compileStatus = $derived.by(() => {
		if (!browserProgress?.started.length) return undefined;
		return downloading ? percent(browserProgress.received) : m.compile_status_compiling();
	});
	// Texpile's TeX Live on its way in, where there is no other TeX to compile with meanwhile
	const texLiveStep = $derived(
		terminalAvailable && effectiveCompileFormat(mainFile.current) === 'latex' && !engineRows({ latex: true, typst: false })[0].found
			? texLiveInstaller.step
			: null
	);
	const faces = $derived([
		...new Set([
			m.wsview_compile_label(),
			m.wsview_stop_label(),
			m.wsview_preview_label(),
			m.wsview_live_label(),
			m.wsview_paused_label(),
			m.compile_status_compiling(),
			m.compile_status_installing(),
			percent(1)
		])
	]);

	/**
	 * What the compile slot is right now: colour, icon, label and click, in one place.
	 *
	 * The state used to be a five-branch chain of near-identical <button> blocks, with the
	 * conditions repeated a sixth time to colour the chevron - so the two could disagree, and did.
	 * One descriptor drives both.
	 */
	const compile = $derived.by((): ComponentProps<typeof CompileButton> => {
		// The project names a command this machine has not accepted: nothing compiles until the
		// banner is answered, so the button says so instead of looking live and refusing on click.
		// This is presentation only - runCompile holds the actual gate, for the six other ways in.
		if (commandPending)
			return {
				tone: 'warning',
				icon: ShieldQuestion,
				label: m.wsview_compile_label(),
				title: m.project_command_blocked_desc(),
				disabled: true,
				onclick: () => {}
			};
		if (texLiveStep)
			return {
				tone: 'primary',
				icon: Download,
				status:
					texLiveStep.phase === 'download'
						? percent(texLiveStep.total ? texLiveStep.received / texLiveStep.total : 0)
						: m.compile_status_installing(),
				label: m.texlive_install(),
				title: texLiveStepText(texLiveStep, texLiveInstaller.status?.year ?? 0),
				onclick: () => askForProgram('latexmk')
			};
		if (compiling)
			return {
				tone: 'error',
				icon: downloading ? Download : Square,
				status: compileStatus,
				label: m.wsview_stop_label(),
				title: withKeyLabel((combo) => m.wsview_stop_compile_title({ combo }), 'compile.stop'),
				onclick: onStopCompile
			};
		// Typst's preview pauses as LaTeX's live mode does: the pane keeps its pages and the engine stops
		if ((typstLive || latexLiveMode()) && pdfPaneOpen) {
			if (typstLive ? typstPaused : draftPaused)
				return {
					tone: 'warning',
					icon: Play,
					label: m.wsview_paused_label(),
					title: m.wsview_engine_stopped_title(),
					onclick: typstLive ? onResumeTypst : onResumeDraft
				};
			return {
				tone: 'success',
				dot: true,
				label: m.wsview_live_label(),
				title: m.wsview_live_preview_running_title(),
				onclick: typstLive ? onPauseTypst : onPauseDraft
			};
		}
		const live = typstLive || latexLiveMode();
		return {
			tone: 'primary',
			icon: Play,
			label: live ? m.wsview_preview_label() : m.wsview_compile_label(),
			title: live ? m.wsview_open_live_preview_title() : withKeyLabel((combo) => m.wsview_compile_title({ combo }), 'compile.run'),
			onclick: onCompile
		};
	});
</script>

<div class="flex items-center {compact ? 'gap-0.5' : 'gap-2 @max-[20rem]:gap-0.5'}">
	<div class="flex items-center {compact ? 'gap-0.5' : 'gap-2 @max-[20rem]:gap-0.5'}">
		<!-- Compile first: the end of the bar nearest the editor -->
		{#if !withCompile}
			<!-- Compile stays on the preview's bar -->
		{:else if fileMode.current}
			<!-- spelled out, and unboxed like Show PDF -->
			<button
				class={compact ? 'title-bar-button gap-1' : `btn btn-xs h-7 ${COMPILE_TONE.primary}`}
				onclick={() => loadedPath && void openWorkspaceForFile(loadedPath)}
			>
				<FolderOpen class={compact ? 'size-3.5' : 'size-4'} />
				<span class="cap-center">{m.wsview_open_in_workspace()}</span>
			</button>
		{:else if guestCompilesHere && !terminalAvailable && !showPdf}
			<div class="relative flex items-center">
				<CompileButton {...compile} {faces} {compact} alone={browserTypst} />
				{#if !browserTypst}<BrowserEngineMenu tone={compile.tone} {compact} />{/if}
			</div>
		{:else if terminalAvailable && !showPdf}
			<div class="relative flex items-center">
				<CompileButton {...compile} {faces} {compact} />
				<!-- border-l-0: the button's right edge already draws the seam, and two hairlines
				     meeting there would read as a heavier line than the outline itself -->
				<button
					class="btn btn-xs {COMPILE_TONE[compile.tone]} rounded-l-none border-l-0 {compact ? 'h-[22px] px-0.5' : 'h-7 px-1'}"
					bind:this={compileMenu.button}
					onclick={compileMenu.toggle}
					use:tip={m.wsview_compile_options()}
					aria-label={m.wsview_compile_options()}
					aria-haspopup="menu"
					aria-expanded={compileMenu.open}
				>
					<ChevronDown class="{compact ? 'size-3' : 'size-3.5'} transition-transform {compileMenu.open ? 'rotate-180' : ''}" />
				</button>
				<CompileOptionsMenu
					menu={compileMenu}
					onConfigure={onConfigureCompile}
					onFromScratch={onCompileFromScratch}
					{onCleanAux}
					latexmkActions={latexmkActionsAvailable}
					{onShowOutput}
					{outputAvailable}
				/>
			</div>
		{/if}
		{#if withCompile && guest && onRequestCompile && !guestCompilesHere && !showPdf}
			<!-- guest: ask the host to compile (its toolchain), in the same spot and style as the
			     host's Compile so the bar reads the same on both sides. Hidden while the host
			     streams a live Typst preview: the stream already follows every keystroke, so a
			     compile request has nothing to produce (the host's Compile only re-opens its
			     preview pane there). Any file shows it, as the host's Compile does: the request
			     compiles the main file. -->
			{#if !guestTypstOffered}
				{@const label = hostCompiling ? m.wsview_stop_label() : m.session_request_compile()}
				{#snippet face(Icon: Component, text: string, shown: boolean)}
					<span class="col-start-1 row-start-1 flex items-center justify-center gap-1.5" class:invisible={!shown}>
						<Icon class={compact ? 'size-3.5' : 'size-4'} />
						{#if !compact}<span class="cap-center">{text}</span>{/if}
					</span>
				{/snippet}
				<button
					class="btn btn-xs {COMPILE_TONE[hostCompiling ? 'error' : 'primary']} {solid}"
					onclick={hostCompiling ? onRequestCompileStop : onRequestCompile}
					use:tip={label}
					aria-label={label}
				>
					<!-- both faces in one cell, so the button keeps its width when it turns into Stop -->
					<span class="grid">
						{@render face(Play, m.session_request_compile(), !hostCompiling)}
						{@render face(Square, m.wsview_stop_label(), hostCompiling)}
					</span>
				</button>
			{/if}
		{/if}
		{#if withRest}
			<ProblemsIndicator class={quiet} onclick={onShowProblems} />
			{#if onSyncToCursor}
				<!-- only while the preview is popped out: its window has no divider chip, and the jump reads the caret in this window -->
				<button
					class={quiet}
					onmousedown={(e) => e.preventDefault()}
					onclick={onSyncToCursor}
					use:tip={syncTargetsPreview ? m.wsview_sync_to_preview_title() : m.wsview_sync_to_pdf_title()}
					aria-label={syncTargetsPreview ? m.wsview_sync_to_preview_aria() : m.wsview_sync_to_pdf_aria()}
				>
					<!-- icon-only: the 1lh wrapper stands in for exactly one text-xs line box - the thing
				     that gives the neighboring chips their content height (18px in this theme, not
				     the 16px the Tailwind default would suggest) - while the glyph stays at their 14px -->
					<span class="flex h-[1lh] items-center"><ArrowRight class="size-3.5" /></span>
				</button>
			{/if}
			{#if commentCount > 0}
				<!-- unresolved review threads, project-wide; hidden at zero, like Problems after a clean compile -->
				<button class="{quiet} gap-1" onclick={onShowComments} use:tip={m.wsview_show_comments_title()}>
					<MessageSquare class="size-3.5" />
					{commentCount}
				</button>
			{/if}
			{#if onShowAgent}
				<OpenAgentButton class={quiet} onOpen={onShowAgent} />
			{/if}
			{#if onPickMode}
				<EditModePicker mode={editModeName} onChange={onPickMode} {compact} />
			{/if}
			{#if showPdf}
				<!-- unboxed like Layout beside it: a border made it the heaviest thing in the title bar -->
				<button class="title-bar-button gap-1" onclick={onTogglePdf} aria-label={m.wsview_show_pdf()} use:tip={m.wsview_show_pdf()}>
					<PanelRight class="size-3.5" />
					<!-- in the layout while hidden, so the title bar can measure what the label costs -->
					<span class={titleBarLayout.pdfIconOnly ? 'invisible absolute' : 'cap-center'} data-title-bar-label>{m.wsview_pdf_label()}</span>
				</button>
			{/if}
		{/if}
	</div>
</div>
