// The bar index.html shows until the first view is up. An external file, because the page's CSP allows no inline script.
(function () {
	const TICK_MS = 100;
	const loading = document.getElementById('loading');
	// packed bytes by file name, written into the page by scripts/webLoadingBar.ts
	const waiting = new Map(Object.entries(JSON.parse(loading.dataset.files)));
	const total = [...waiting.values()].reduce((sum, bytes) => sum + bytes, 0);
	const fill = loading.querySelector('i');
	const label = loading.querySelector('span');
	let arrived = 0;
	let began = Infinity;
	let last = 0;
	let shown = 0;

	// one of the app's first files did not arrive, and nothing of the app runs to say so
	function offerReload() {
		clearInterval(clock);
		const reload = document.createElement('button');
		reload.textContent = 'Reload';
		reload.onclick = () => location.reload();
		loading.setAttribute('role', 'alert');
		fill.parentElement.style.visibility = 'hidden';
		label.replaceChildren('Texpile did not load. ', reload);
	}

	// the app's own tags wait in the page's template; its first module runs once the styles are there
	function startApp() {
		const tags = loading.querySelector('template').content.cloneNode(true);
		const app = tags.querySelector('script');
		const styles = tags.querySelector('[rel=stylesheet]');
		app.remove();
		app.onerror = offerReload;
		styles.onload = styles.onerror = () => document.head.append(app);
		document.head.append(tags);
	}

	function collect() {
		for (const entry of performance.getEntriesByType('resource')) {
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
	function underWay() {
		if (!arrived || !waiting.size) return 0;
		const speed = arrived / Math.max(1, last - began);
		return Math.min(speed * (performance.now() - last), 0.9 * Math.max(...waiting.values()));
	}

	function draw() {
		if (!loading.isConnected) return clearInterval(clock);
		collect();
		shown = Math.max(shown, Math.min(100, Math.floor((100 * (arrived + underWay())) / total)));
		fill.style.width = label.textContent = `${shown}%`;
		loading.setAttribute('aria-valuenow', String(shown));
	}

	const clock = setInterval(draw, TICK_MS);
	draw();
	startApp();
})();
