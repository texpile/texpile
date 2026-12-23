// What comments on the PDF need of the workspace, held once here: the PDF shows in the pane, its split views and the
// window it pops out to, none of which knows the workspace
import type { CommentsController } from '$lib/workspace/commentsController.svelte';
import type { CommentThread } from '$lib/comments/log';
import type { PageBox, SourcePlace } from '$lib/workspace/syncTexPlaces';

export type SourceText = { file: string; text: string };

export type PdfCommentsHost = {
	comments: CommentsController;
	/** the open threads the PDF marks; files are root-relative */
	readonly threads: CommentThread[];
	/** the PDF is a LaTeX document's, and a comment can be made on it now */
	readonly offered: boolean;
	/** asks for a name to sign with when there is none; false when none was given */
	ensureName(): Promise<boolean>;
	/** a file's text as it is now, or null for one that is not in the folder */
	readText(file: string): Promise<string | null>;
	/** the file was edited after the PDF on screen was made */
	changedSincePdf(file: string): Promise<boolean>;
	/** the document's source files, the main one first */
	sources(): Promise<SourceText[]>;
	/** the source behind a point of a page, in points from its top left */
	sourceOf(page: number, x: number, y: number): Promise<SourcePlace | null>;
	/** where a source line prints */
	boxOf(file: string, line: number): Promise<PageBox | null>;
};

class PdfCommentsSlot {
	current = $state.raw<PdfCommentsHost | null>(null);
}

export const pdfComments = new PdfCommentsSlot();
