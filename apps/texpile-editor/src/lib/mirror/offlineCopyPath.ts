/** `chapter (offline copy).tex` beside `chapter.tex`, numbered when taken */
export function offlineCopyPath(path: string, taken: (path: string) => boolean): string {
	const dot = path.lastIndexOf('.');
	const stem = dot > path.lastIndexOf('/') ? path.slice(0, dot) : path;
	const ext = stem === path ? '' : path.slice(dot);
	let copy = `${stem} (offline copy)${ext}`;
	for (let n = 2; taken(copy); n++) copy = `${stem} (offline copy ${n})${ext}`;
	return copy;
}
