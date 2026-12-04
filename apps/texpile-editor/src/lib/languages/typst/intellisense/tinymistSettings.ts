import type { LSPClient } from '@codemirror/lsp-client';
import { settings } from '$lib/settings';

export function readTinymistSettings(text: string): { settings: Record<string, unknown>; valid: boolean } {
	if (!text.trim()) return { settings: {}, valid: true };
	try {
		const value: unknown = JSON.parse(text);
		if (value && typeof value === 'object' && !Array.isArray(value)) return { settings: value as Record<string, unknown>, valid: true };
	} catch {
		/* falls through to invalid */
	}
	return { settings: {}, valid: false };
}

/**
 * Texpile's tinymist settings, sent WHOLE on every push.
 *
 * tinymist does not merge a didChangeConfiguration into what it has: every key a push leaves out
 * goes back to its default (config.rs, `update_by_map`). A push of the export path alone turned the
 * formatter off, and one of the formatter alone forgot the export path - so every push goes through
 * pushTinymistSettings, with all of them.
 */
const serverSettings: {
	/** tinymist ships with the formatter disabled; typstyle is the one its VS Code extension binds */
	formatterMode: 'typstyle';
	// no lint: in tinymist 0.15 its jobs deadlock the thread pool and compiles stop until a restart (issue 166)
	/** where an export writes; set per export (see typstClientForExport) */
	outputPath?: string;
} = { formatterMode: 'typstyle' };

// the user's tinymist settings win over Texpile's own; an export keeps its own outputPath
export function allTinymistSettings(): Record<string, unknown> {
	const { outputPath, ...own } = serverSettings;
	return {
		...own,
		...readTinymistSettings(settings.current.tinymistSettings ?? '').settings,
		...(outputPath ? { outputPath } : {})
	};
}

export function pushTinymistSettings(client: LSPClient): void {
	client.notification('workspace/didChangeConfiguration', { settings: allTinymistSettings() });
}

export function setExportOutputPath(outputPath: string): void {
	serverSettings.outputPath = outputPath;
}

export function tinymistIndent(): number {
	const size = allTinymistSettings().formatterIndentSize;
	return typeof size === 'number' && size > 0 ? size : 2;
}
