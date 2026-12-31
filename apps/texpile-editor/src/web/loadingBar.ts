// the bar index.html shows until the first view is up; App removes it
const TICK_MS = 100;

/** packed bytes by file name, written into the page by scripts/webPage.ts */
function firstViewFiles(): Map<string, number> {
	const list = document.getElementById('first-view-files')?.textContent;
	return new Map(Object.entries(JSON.parse(list ?? '{}') as Record<string, number>));
}

export function showDownload(): { offerReload: () => void } {
	const loading = document.getElementById('loading')!;
	const fill = loading.querySelector('i')!;
	const label = loading.querySelector('span')!;
	const waiting = firstViewFiles();
	const total = [...waiting.values()].reduce((sum, bytes) => sum + bytes, 0);
	let arrived = 0;
	let began = Infinity;
	let last = 0;
	let shown = 0;

	function collect(): void {
		for (const entry of performance.getEntriesByType('resource') as PerformanceResourceTiming[]) {
			const name = entry.name.slice(entry.name.lastIndexOf('/') + 1);
			const bytes = waiting.get(name);
			if (bytes === undefined) continue;
			waiting.delete(name);
			arrived += bytes;
			began = Math.min(began, entry.startTime);
			last = Math.max(last, entry.responseEnd);
		}
	}

	// the browser tells of a file only once all of it is there, so the bar goes on at the speed so far, inside the next file
	function underWay(): number {
		if (!arrived || !waiting.size) return 0;
		const speed = arrived / Math.max(1, last - began);
		return Math.min(speed * (performance.now() - last), 0.9 * Math.max(...waiting.values()));
	}

	function draw(): void {
		if (!loading.isConnected) return clearInterval(clock);
		if (!total) return;
		collect();
		shown = Math.max(shown, Math.min(100, Math.floor((100 * (arrived + underWay())) / total)));
		fill.style.width = label.textContent = `${shown}%`;
		loading.setAttribute('aria-valuenow', String(shown));
	}

	// nothing of the app runs yet to say so itself
	function offerReload(): void {
		clearInterval(clock);
		const reload = document.createElement('button');
		reload.textContent = 'Reload';
		reload.onclick = () => location.reload();
		loading.setAttribute('role', 'alert');
		fill.parentElement!.style.visibility = 'hidden';
		label.replaceChildren('Texpile did not load. ', reload);
	}

	const clock = setInterval(draw, TICK_MS);
	return { offerReload };
}
