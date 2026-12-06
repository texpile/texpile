const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
const MAX_LENGTH = 80;

/** a project's name as a folder name every OS accepts */
export function mirrorFolderName(name: string): string {
	const cleaned = name
		.replace(/[<>:"/\\|?*]/g, ' ')
		.replace(/\p{Cc}/gu, ' ')
		.replace(/\s+/g, ' ')
		.trim()
		.slice(0, MAX_LENGTH)
		.replace(/[. ]+$/, '');
	if (!cleaned || cleaned.startsWith('.')) return cleaned.replace(/^\.+/, '') || 'Project';
	return RESERVED.test(cleaned) ? `${cleaned}_` : cleaned;
}

/** `name`, or `name (2)`, `name (3)` and so on when it is taken */
export function freeFolderName(name: string, taken: (candidate: string) => boolean): string {
	if (!taken(name)) return name;
	let n = 2;
	while (taken(`${name} (${n})`)) n++;
	return `${name} (${n})`;
}
