import { nativeBridge } from '$lib/workspace/fileSystem';
import { stopBrowserFigures } from './browserTikzEngine';
import { onFiguresChange, openFigureCount } from '../anchor/openFigures.svelte';

// long enough that closing one figure and opening the next keeps the preamble loaded
const IDLE_MS = 60_000;

function stopEngines(): void {
	void nativeBridge()?.drawStop?.();
	stopBrowserFigures();
}

export function stopEngineWhenIdle(): () => void {
	let timer: ReturnType<typeof setTimeout> | undefined;
	const stop = onFiguresChange(() => {
		clearTimeout(timer);
		if (openFigureCount() === 0) timer = setTimeout(stopEngines, IDLE_MS);
	});
	return () => {
		clearTimeout(timer);
		stop();
	};
}
