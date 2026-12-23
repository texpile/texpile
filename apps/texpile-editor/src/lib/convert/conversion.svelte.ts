// Convert to: a file of the open folder written as a new file beside it, from the file tree, the File menu or the palette
import { activeFilePath, mainFile, workspaceRoot } from '$lib/workspace/workspaceStore';
import { basename, revealItem } from '$lib/workspace/fileSystem';
import { settings } from '$lib/settings';
import { openPreferencesAt } from '$lib/stores/dialogStore';
import { toaster } from '$lib/modals/toaster-svelte';
import { convertAvailable, pandocInstalled, writeConversion } from './convertBridge';
import { targetName, targetsFor, type ConvertTarget } from './convertTargets';
import { m } from '$lib/paraglide/messages';

/** what the workspace lends a conversion while it is mounted; none for a guest, who has no folder on disk */
type ConvertContext = {
	flushSaves: () => Promise<unknown>;
	refreshTree: () => void;
};

function sayPandocMissing(): void {
	toaster.error({
		title: m.convert_failed(),
		description: m.compile_tool_missing({ tool: 'Pandoc' }),
		duration: 8000,
		action: { label: m.prefs_group_integrations(), onClick: () => openPreferencesAt('integrations') }
	});
}

class Conversion {
	private context = $state.raw<ConvertContext | null>(null);
	private busy = false;

	connect(context: ConvertContext | null): void {
		this.context = context;
	}

	targets(file: string | null): ConvertTarget[] {
		if (settings.current.pandocEnabled === false || !convertAvailable()) return [];
		return file && this.context && workspaceRoot.current ? targetsFor(file) : [];
	}

	/** what the File menu converts: the paper rather than the chapter open in it, or an open Markdown file */
	get menuFile(): string | null {
		const open = activeFilePath.current;
		return open && /\.md$/i.test(open) ? open : (mainFile.current ?? open);
	}

	get menuTargets(): ConvertTarget[] {
		return this.targets(this.menuFile);
	}

	async convert(file: string | null, to: ConvertTarget): Promise<void> {
		const root = workspaceRoot.current;
		const context = this.context;
		if (this.busy || !file || !root || !context || !this.targets(file).includes(to)) return;
		this.busy = true;
		let working: string | undefined;
		try {
			if (!(await pandocInstalled())) return sayPandocMissing();
			working = toaster.create({
				type: 'loading',
				title: m.convert_working({ name: basename(file), format: targetName(to) }),
				duration: Infinity
			});
			await context.flushSaves();
			const { output, leftOut } = await writeConversion({ root, file, mainFile: mainFile.current, to });
			toaster.success({
				title: m.convert_done({ name: basename(output) }),
				description: leftOut && m.convert_left_out({ name: leftOut }),
				duration: 6000,
				action: { label: m.filetree_menu_reveal(), onClick: () => void revealItem(output) }
			});
			if (this.context === context) context.refreshTree();
		} catch (err) {
			console.warn('conversion failed:', err);
			toaster.error({ title: m.convert_failed(), description: err instanceof Error ? err.message : String(err), duration: 10000 });
		} finally {
			if (working) toaster.dismiss(working);
			this.busy = false;
		}
	}
}

export const conversion = new Conversion();
