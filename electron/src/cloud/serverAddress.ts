const THIS_COMPUTER = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

/** where a self-hosted server answers, from the address the window knows it by; plain http for this computer only */
export function serverBase(address: string): string {
	const url = new URL(`${THIS_COMPUTER.test(address) ? 'http' : 'https'}://${address}`);
	if (url.host !== address || url.username) throw new Error('not a server address');
	return url.origin;
}
