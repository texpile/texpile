import type * as Y from 'yjs';
import type { ReviewDocs, ReviewDocView } from '../review/reviewTypes';
import type { OverleafDocLink } from '../ot/overleafDocLink';

export type MirrorReviewSource = {
	links: ReadonlyMap<string, OverleafDocLink>;
	pathOf(id: string): string | undefined;
	textOf(id: string): Y.Text | null;
	isDoc(path: string): boolean;
};

/** the docs of the mirror that are joined, as the review reads and marks them */
export function reviewDocsOf(source: MirrorReviewSource): ReviewDocs {
	function all(): ReviewDocView[] {
		return [...source.links].flatMap(([id, link]) => {
			const path = source.pathOf(id);
			const ytext = source.textOf(id);
			if (!path || !ytext || link.state !== 'live') return [];
			let text: string | undefined;
			return [
				{
					id,
					path,
					ranges: link.ranges,
					get text() {
						return (text ??= ytext.toString());
					}
				}
			];
		});
	}
	return {
		all,
		byPath: (path) => all().find((doc) => doc.path === path),
		hasDoc: source.isDoc,
		addComment: (docId, from, to, threadId) => source.links.get(docId)?.addComment(from, to, threadId),
		dropComment: (docId, threadId) => source.links.get(docId)?.dropComment(threadId),
		refreshRanges: (docId) => source.links.get(docId)?.refreshRangesSoon(),
		sendUntracked: (docId, insert, changeIds) => source.links.get(docId)?.sendUntracked(insert, changeIds)
	};
}
