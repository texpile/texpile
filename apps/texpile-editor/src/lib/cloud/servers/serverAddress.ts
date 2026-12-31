/** Texpile's own server. A self-hosted one goes by its address, such as `texpile.physics.example.edu` */
export const TEXPILE_SERVER = '';

const THIS_COMPUTER = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

/** the address in what somebody typed or a link names; null when it is none, or plain http to another computer */
export function serverAddressOf(typed: string): string | null {
	const text = typed.trim();
	try {
		const url = new URL(text.includes('://') ? text : `https://${text}`);
		// Chromium keeps a space in a host as %20
		if (!url.host || url.host.includes('%') || url.username || url.pathname !== '/' || url.search || url.hash) return null;
		return url.protocol === 'https:' || (url.protocol === 'http:' && THIS_COMPUTER.test(url.host)) ? url.host : null;
	} catch {
		return null;
	}
}

/** where people edit through; plain ws for this computer only */
export function serverSocketUrl(address: string): string {
	return `${THIS_COMPUTER.test(address) ? 'ws' : 'wss'}://${address}`;
}
