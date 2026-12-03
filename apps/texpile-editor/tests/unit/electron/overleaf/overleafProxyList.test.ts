import { it, expect } from 'vitest';
import { parseProxyList } from '../../../../../../electron/src/overleaf/network/overleafProxyList';

it('reads the hops of a PAC-style answer in order', () => {
	expect(parseProxyList('PROXY proxy.corp:8080; HTTPS [::1]:3128; SOCKS5 s:1080; DIRECT')).toEqual([
		{ kind: 'proxy', host: 'proxy.corp', port: 8080, tls: false },
		{ kind: 'proxy', host: '::1', port: 3128, tls: true },
		{ kind: 'socks' },
		{ kind: 'direct' }
	]);
});

it('gives a proxy without a port the scheme default', () => {
	expect(parseProxyList('HTTPS secure.corp')).toEqual([{ kind: 'proxy', host: 'secure.corp', port: 443, tls: true }]);
});
