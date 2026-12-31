// TeX Live files earlier runs opened before they arrived, which the next run fetches ahead

function storageKey(run: string): string {
	return `texpile:browserTexMissed:${run}`;
}

export function learnedFiles(run: string): string[] {
	try {
		return JSON.parse(localStorage.getItem(storageKey(run)) ?? '[]') as string[];
	} catch {
		return [];
	}
}

export function learnFiles(run: string, missed: readonly string[]): void {
	if (missed.length) localStorage.setItem(storageKey(run), JSON.stringify([...new Set([...learnedFiles(run), ...missed])]));
}
