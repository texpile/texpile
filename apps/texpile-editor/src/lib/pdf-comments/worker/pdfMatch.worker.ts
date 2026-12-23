// matching a PDF's words with their source reads whole files: seconds on a 1.9 MB paper
import { pdfLetters, sourceLetters, type PdfLetters, type PdfPiece, type SourceLetters } from '../match/letters';
import { latexTreeOf } from '$lib/languages/latex/syntax/latexTrees';
import { objectsIn, pictureTurn } from '../source/sourceObjects';
import { pickInSource } from '../source/pickInSource';
import { placeOnPages } from '../source/placeOnPages';
import type { MatchReply, MatchRequest } from './matchMessages';

const MOST_SOURCES = 12;
const documents = new Map<number, { pages: PdfPiece[][]; letters: PdfLetters }>();
const sources = new Map<string, SourceLetters>();

function lettersOfSource(text: string): SourceLetters {
	const known = sources.get(text) ?? sourceLetters(text);
	sources.delete(text);
	sources.set(text, known);
	if (sources.size > MOST_SOURCES) sources.delete(sources.keys().next().value!);
	return known;
}

function answer(request: MatchRequest): MatchReply['answer'] {
	switch (request.kind) {
		case 'pick':
			return pickInSource(request.ask, lettersOfSource(request.ask.text));
		case 'document':
			documents.set(request.ask.doc, { pages: request.ask.pages, letters: pdfLetters(request.ask.pages) });
			return null;
		case 'forget':
			documents.delete(request.ask.doc);
			return null;
		case 'place': {
			const { text, ranges } = request.ask;
			const pdf = documents.get(request.ask.doc);
			if (!pdf) return [];
			const source = lettersOfSource(text);
			return ranges.map((r) => ({ id: r.id, ...placeOnPages(text, source, pdf.letters, pdf.pages, r) }));
		}
		case 'objects': {
			const { text } = request.ask;
			const tree = latexTreeOf(text);
			return objectsIn(text, tree, 0, text.length).map((range) => ({ range, picture: pictureTurn(text, tree, range.from) }));
		}
	}
}

self.onmessage = (event: MessageEvent<MatchRequest>) => {
	const { id } = event.data;
	let reply: MatchReply;
	try {
		reply = { id, answer: answer(event.data) };
	} catch (err) {
		reply = { id, error: err instanceof Error ? err.message : String(err) };
	}
	(self as unknown as { postMessage: (m: MatchReply) => void }).postMessage(reply);
};
