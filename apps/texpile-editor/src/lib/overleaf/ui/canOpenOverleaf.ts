import { settings } from '$lib/settings';

/** Overleaf needs the Electron bridge, and its switch in Integrations on */
export function canOpenOverleaf(): boolean {
	return typeof window !== 'undefined' && !!window.texpileOverleaf && settings.current.overleafEnabled !== false;
}
