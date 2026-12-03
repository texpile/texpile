export type ProxyHop = { kind: 'direct' } | { kind: 'proxy'; host: string; port: number; tls: boolean } | { kind: 'socks' };

/** reads the PAC-style answer of Session.resolveProxy: "PROXY a:80; HTTPS b:443; SOCKS5 c:1080; DIRECT" */
export function parseProxyList(pac: string): ProxyHop[] {
	const hops: ProxyHop[] = [];
	for (const entry of pac.split(';')) {
		const [word, address] = entry.trim().split(/\s+/);
		switch (word?.toUpperCase()) {
			case 'DIRECT':
				hops.push({ kind: 'direct' });
				break;
			case 'PROXY':
			case 'HTTP':
			case 'HTTPS': {
				const match = address?.match(/^(?:\[([^\]]+)\]|([^:]+))(?::(\d+))?$/);
				if (!match) break;
				const tls = word.toUpperCase() === 'HTTPS';
				hops.push({ kind: 'proxy', host: match[1] ?? match[2], port: Number(match[3]) || (tls ? 443 : 80), tls });
				break;
			}
			case 'SOCKS':
			case 'SOCKS4':
			case 'SOCKS5':
				hops.push({ kind: 'socks' });
				break;
		}
	}
	return hops;
}
