// The compile-command dialog and the Format-document modal: opening rules, gating, and the
// run itself (latexindent for LaTeX through the provider, typstyle through tinymist).
import { fileService } from '$lib/files/service/fileService';
import { CompileSettings } from '$lib/workspace/compileSettings.svelte';
import { runFormat } from '$lib/workspace/editorCommands';
import { formatTypstDocument, typstBridgeAvailable } from '$lib/languages/typst/intellisense/lspClient';
import { workspaceRoot, texFiles, mainFile } from '$lib/workspace/workspaceStore';
import type { WorkspaceProvider } from '$lib/workspace/workspaceProvider';
import type { MainFilePrompt } from '$lib/workspace/mainFilePrompt.svelte';
import type { WorkspaceDoc } from './workspaceDoc.svelte';
import type { WorkspaceCompileState } from './workspaceCompileState.svelte';
import type { CompilePipeline } from '$lib/workspace/compilePipeline.svelte';
import type { FileWriter } from '$lib/buffers/fileWriter';
import { diskEdits } from '$lib/files/sync/diskMerge';
import { sourceCmView, viewMode } from '$lib/stores/editorStore';
import { viewing } from '$lib/comments/activeSuggestions.svelte';

type FormattingDeps = {
	provider: WorkspaceProvider;
	wsdoc: WorkspaceDoc;
	hostMode: () => boolean;
	cc: () => WorkspaceCompileState;
	compiler: () => CompilePipeline;
	saver: () => FileWriter;
	mainPrompt: () => MainFilePrompt;
};

export class WorkspaceFormatting {
	// compile-command dialog state lives in lib/workspace/compileSettings.svelte.ts
	readonly compileSettings: CompileSettings;
	formatModalOpen = $state(false);
	formatting = $state(false);

	constructor(private d: FormattingDeps) {
		const { cc } = d;
		this.compileSettings = new CompileSettings(
			() => cc().command,
			(c) => (cc().command = c),
			() => d.compiler().runCompile()
		);
	}

	/**
	 * Everything in the modal - the Format readout, which lane's settings show, the default
	 * command - derives from the main file, so opened without one it can only show the LaTeX
	 * fallback, which for a Typst folder is wrong on every row. Ask for the main first and open
	 * the modal after; even dismissing the picker settles the detected candidate, so what follows
	 * shows a real lane. An empty folder skips straight in - there is nothing to pick - and a
	 * guest has no main file to set (compiling is the host's).
	 */
	openCompileModal(): void {
		if (this.d.hostMode() && !mainFile.current && texFiles.current.length > 0 && !this.d.mainPrompt().open) {
			void this.d.mainPrompt().prompt(() => this.compileSettings.open());
			return;
		}
		this.compileSettings.open();
	}

	saveCompileCommand(thenRun: boolean) {
		return this.compileSettings.save(thenRun);
	}

	// LaTeX goes through latexindent, which the provider must offer; Typst through the typstyle inside tinymist
	canFormatDoc(): boolean {
		const { doc } = this.d.wsdoc;
		if (viewing.current) return false;
		if (doc.kind === 'tex') return this.d.provider.caps.format;
		return doc.kind === 'typ' && typstBridgeAvailable();
	}

	openFormatModal(): void {
		if (!this.d.wsdoc.doc.path || !this.canFormatDoc()) return;
		this.formatModalOpen = true;
	}

	/** the shortcut's Format Document: no dialog and no toast, then saved, so it can take Ctrl+S */
	async formatAndSave(): Promise<void> {
		if (this.formatting || !this.canFormatDoc()) return;
		if (await this.runFormatNow(true)) this.d.wsdoc.save();
	}

	// word by word through the source editor, so the caret stays where it was typing
	private applyFormatted(text: string): void {
		const { doc } = this.d.wsdoc;
		const view = viewMode.current === 'source' ? sourceCmView.current : null;
		const shown = view?.state.doc.toString();
		if (!view || shown !== doc.texSource) return doc.replaceSource(text);
		view.dispatch({ changes: diskEdits(shown, text), userEvent: 'input.format' });
	}

	runFormatNow(quiet = false) {
		const { doc } = this.d.wsdoc;
		this.formatModalOpen = false;
		return runFormat({
			quiet,
			canApply: () => !viewing.current,
			getLoadedPath: () => doc.path,
			getSource: () => doc.texSource,
			getEol: () => doc.eol,
			flushSaves: () => this.d.saver().flushAndWait(),
			format:
				doc.kind === 'typ' ? (p, text) => formatTypstDocument(workspaceRoot.current, p, text) : (p, text) => fileService.format(p, text),
			applyFormatted: (text) => this.applyFormatted(text),
			setBusy: (b) => (this.formatting = b)
		});
	}
}
