// the --motion-* speeds in app.css, for Svelte transitions and timers that wait one out. 0 under reduced motion
export type MotionSpeed = 'fast' | 'normal' | 'slow';

export function motionReduced(): boolean {
	return typeof document !== 'undefined' && document.documentElement.hasAttribute('data-reduce-motion');
}

export function motionMs(speed: MotionSpeed = 'normal'): number {
	if (typeof document === 'undefined') return 0;
	return cssTimeMs(getComputedStyle(document.documentElement).getPropertyValue(`--motion-${speed}`));
}

/** the packaged build minifies 200ms to .2s */
export function cssTimeMs(value: string): number {
	const time = value.trim();
	const n = parseFloat(time);
	if (Number.isNaN(n)) return 0;
	return time.endsWith('ms') ? n : time.endsWith('s') ? n * 1000 : n;
}
