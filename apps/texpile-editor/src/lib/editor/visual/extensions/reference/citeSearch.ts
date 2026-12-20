// the workspace's ways to cite a work the bibliography does not hold yet, offered at the end of the @ list
import { m } from '$lib/paraglide/messages';
import type { ReferenceItem } from './referenceItems';

export type CiteSearchHost = {
	canZotero(): boolean;
	zotero(query: string): void;
	canDoi(): boolean;
	doi(query: string): void;
};

let host: CiteSearchHost | null = null;

export function setCiteSearchHost(next: CiteSearchHost | null): void {
	host = next;
}

export function citeSearchItems(query: string): ReferenceItem[] {
	const items: ReferenceItem[] = [];
	if (host?.canZotero())
		items.push({
			type: 'zotero',
			id: 'search:zotero',
			displayText: query ? m.cite_at_zotero_query({ query }) : m.cite_at_zotero(),
			payload: { query }
		});
	if (host?.canDoi())
		items.push({
			type: 'doi',
			id: 'search:doi',
			displayText: query ? m.cite_at_doi_query({ query }) : m.cite_at_doi(),
			payload: { query }
		});
	return items;
}

/** false for an item that is not a search row */
export function runCiteSearch(item: ReferenceItem): boolean {
	if (item.type !== 'zotero' && item.type !== 'doi') return false;
	const { query } = item.payload as { query: string };
	if (item.type === 'zotero') host?.zotero(query);
	else host?.doi(query);
	return true;
}
