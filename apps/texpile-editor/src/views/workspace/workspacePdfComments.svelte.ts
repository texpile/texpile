// Comments on the compiled PDF: what the pane needs of the workspace (lib/pdf-comments)
import { untrack } from 'svelte';
import { pdfComments, type PdfCommentsHost } from '$lib/pdf-comments/pdfCommentsHost.svelte';
import type { CommentsController } from '$lib/workspace/commentsController.svelte';
import { isSuggestion } from '$lib/comments/suggest';
import { viewing } from '$lib/comments/activeSuggestions.svelte';
import { collabGuest } from '$lib/collab/guestStore.svelte';
import { mirrorShowsHostPdf } from '$lib/collab/mirror/hostPreview.svelte';
import { textNow } from '$lib/buffers/textNow';
import { ensureName } from '$lib/identity/ownName.svelte';
import { fileService } from '$lib/files/service/fileService';
import { relativeTo } from '$lib/workspace/fileSystem';
import { documentFiles } from '$lib/workspace/document/documentFiles';
import { openPathOf, pageBoxOf, sourcePlaceOf } from '$lib/workspace/syncTexPlaces';
import { fileMode } from '$lib/workspace/fileMode.svelte';
import { documentMainFile, workspaceRoot } from '$lib/workspace/workspaceStore';

type PdfCommentsWiring = {
	comments: CommentsController;
	guest: () => boolean;
	expectedPdfPath: () => string | null;
	flushSaves: () => Promise<unknown>;
};

const TEX = /\.(?:tex|ltx|latex|sty|cls)$/i;

export function wirePdfComments(d: PdfCommentsWiring): void {
	const side = { fromHost: () => d.guest() || mirrorShowsHostPdf(), expectedPdfPath: d.expectedPdfPath };
	// a session's PDF comes with no date to hold against its files, so their texts are kept from when it came
	let textsAtPdf = new Map<string, string>();
	$effect(() => {
		if (!collabGuest.pdf || !side.fromHost()) return;
		const files = untrack(() => collabGuest.files).filter((f) => TEX.test(f.rel));
		textsAtPdf = new Map(files.map((f) => [f.rel, collabGuest.ytextFor(f.rel)?.toString() ?? '']));
	});

	async function readText(file: string): Promise<string | null> {
		if (d.guest()) return collabGuest.ytextFor(file)?.toString() ?? null;
		try {
			return await textNow(openPathOf(file, false));
		} catch {
			return null;
		}
	}

	const host: PdfCommentsHost = {
		comments: d.comments,
		get threads() {
			return d.comments.withKnownAnchors(d.comments.threads).filter((t) => !t.resolved && !isSuggestion(t) && TEX.test(t.file));
		},
		get offered() {
			if (d.comments.store.locked || viewing.current || fileMode.current || /\.typ$/i.test(documentMainFile() ?? '')) return false;
			// a shared project's server has the PDF without its SyncTeX data
			return !d.guest() || (collabGuest.status === 'online' && !collabGuest.cloud);
		},
		ensureName: () => (d.guest() ? Promise.resolve(true) : ensureName(workspaceRoot.current)),
		readText,
		async changedSincePdf(file) {
			if (side.fromHost()) {
				const compiled = collabGuest.pdfCopy.compiledHere;
				return (compiled ? compiled.texts[file] : textsAtPdf.get(file)) !== collabGuest.ytextFor(file)?.toString();
			}
			const pdf = d.expectedPdfPath();
			if (!pdf) return false;
			await d.flushSaves();
			const [source, output] = await Promise.all([fileService.stat(openPathOf(file, false)), fileService.stat(pdf)]);
			return source.mtimeMs > output.mtimeMs;
		},
		async sources() {
			const root = workspaceRoot.current;
			const main = documentMainFile();
			if (!root || !main) return [];
			const files = await documentFiles(main, root, async (path) => {
				const text = await readText(relativeTo(root, path));
				if (text === null) throw new Error(`${path} is not there`);
				return text;
			}).catch(() => []);
			return files.flatMap((f) => (f.missing ? [] : [{ file: relativeTo(root, f.path).replace(/\\/g, '/'), text: f.text! }]));
		},
		sourceOf: (page, x, y) => sourcePlaceOf(side, page, x, y),
		boxOf: (file, line) => pageBoxOf(side, file, line)
	};
	$effect(() => {
		pdfComments.current = host;
		return () => {
			if (pdfComments.current === host) pdfComments.current = null;
		};
	});
}
