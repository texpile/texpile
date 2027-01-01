// the .bcf biblatex writes for biber
const SOURCE = /<bcf:datasource type="file"([^>]*)>([^<]+)</g;
const ENTITIES: Record<string, string> = { '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'", '&amp;': '&' };

/** the .bib files it names; a pattern such as chapters/*.bib is left out */
export function bibFilesOfBcf(bcf: string): string[] {
	const named = [...bcf.matchAll(SOURCE)].filter(([, attributes]) => !attributes.includes('glob="true"'));
	return [...new Set(named.map(([, , name]) => name.replace(/&\w+;/g, (entity) => ENTITIES[entity] ?? entity)))];
}
