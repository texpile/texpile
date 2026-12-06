function clean(server: string): string {
	return server.trim().replace(/\/+$/, '').toLowerCase();
}

/** whether two server addresses name the same Overleaf */
export function sameServer(a: string, b: string): boolean {
	return clean(a) === clean(b);
}
