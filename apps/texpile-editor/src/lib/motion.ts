// the --motion-* speeds in app.css, for Svelte transitions and timers that wait one out. 0 under reduced motion
export type MotionSpeed = 'fast' | 'normal' | 'slow';

export function motionMs(speed: MotionSpeed = 'normal'): number {
	if (typeof document === 'undefined') return 0;
	return parseFloat(getComputedStyle(document.documentElement).getPropertyValue(`--motion-${speed}`)) || 0;
}
