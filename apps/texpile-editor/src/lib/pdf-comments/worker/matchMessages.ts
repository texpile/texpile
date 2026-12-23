import type { PdfPiece } from '../match/letters';
import type { Range } from '../match/places';
import type { Pick } from '../source/pickInSource';
import type { PlaceOnPages } from '../source/placeOnPages';
import type { SourceObject } from '../source/sourceObjects';

export type MatchJobs = {
	pick: { ask: Pick; answer: Range | null };
	/** a PDF's whole text, kept under its number for `place` until `forget` */
	document: { ask: { doc: number; pages: PdfPiece[][] }; answer: null };
	forget: { ask: { doc: number }; answer: null };
	place: { ask: { doc: number; text: string; ranges: ({ id: string } & Range)[] }; answer: ({ id: string } & PlaceOnPages)[] };
	/** a file's pictures, drawings and tables */
	objects: { ask: { text: string }; answer: SourceObject[] };
};

export type MatchKind = keyof MatchJobs;
export type MatchRequest = { [K in MatchKind]: { id: number; kind: K; ask: MatchJobs[K]['ask'] } }[MatchKind];
export type MatchReply = { id: number; answer?: MatchJobs[MatchKind]['answer']; error?: string };
