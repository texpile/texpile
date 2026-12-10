import type { OverleafRanges } from '../ot/overleafRanges';
import type { SuggestedChange } from './overleafSuggestions';

export type RemoteMessage = { id: string; content: string; at: string; by: string };

/** a comment thread of Overleaf that sits on text of a doc */
export type RemoteComment = {
	id: string;
	docId: string;
	path: string;
	from: number;
	to: number;
	messages: RemoteMessage[];
	resolved: boolean;
	resolvedBy: string;
};

export type RemoteSuggestion = SuggestedChange & { docId: string; path: string; by: string };

/** a joined doc as the review reads it: its text and the ranges positioned in it */
export type ReviewDocView = { id: string; path: string; text: string; ranges: OverleafRanges };

/** what the review does to the docs */
export type ReviewDocs = {
	all(): ReviewDocView[];
	byPath(path: string): ReviewDocView | undefined;
	/** the path is a doc of Overleaf, joined or not */
	hasDoc(path: string): boolean;
	addComment(docId: string, from: number, to: number, threadId: string): void;
	dropComment(docId: string, threadId: string): void;
	refreshRanges(docId: string): void;
	/** the next edit that puts `insert` into the doc goes out on its own, untracked */
	sendUntracked(docId: string, insert: string, changeIds: readonly string[]): void;
};
