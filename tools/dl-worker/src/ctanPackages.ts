// the TeX Live packages the browser's TeX lacks, from CTAN: a browser may not read a mirror itself, and a mirror drops a
// package's archive when the next revision comes
import type { R2Bucket } from './index';

// vendor/ctan/<year>/ has what the browser asks for and nothing else of the mirror
const PACKAGE_LIST = /^vendor\/ctan\/(\d{4})\/(tlpkg\/texlive\.tlpdb\.xz)$/;
const ARCHIVE = /^vendor\/ctan\/(\d{4})\/(archive\/[\w.+-]+\.r\d+\.tar\.xz)$/;

const UTAH = 'https://ftp.math.utah.edu/pub';
const LIST_SECONDS = 3600;

async function fromCtan(year: string, file: string): Promise<Response | null> {
	// the year's last state is there once the next TeX Live is out, and tlnet is that next one from then on
	for (const root of [`${UTAH}/tex/historic/systems/texlive/${year}/tlnet-final`, `${UTAH}/ctan/tex-archive/systems/texlive/tlnet`]) {
		const response = await fetch(`${root}/${file}`, { cf: { cacheEverything: true, cacheTtl: LIST_SECONDS } } as RequestInit);
		if (response.ok) return response;
	}
	return null;
}

/** the package list, which changes every day and is never stored */
export async function packageList(key: string): Promise<Response | null> {
	const [, year, file] = PACKAGE_LIST.exec(key) ?? [];
	if (!year) return null;
	const found = await fromCtan(year, file);
	if (!found) return new Response('CTAN did not answer', { status: 502, headers: { 'access-control-allow-origin': '*' } });
	return new Response(found.body, {
		headers: {
			'content-type': 'application/x-xz',
			'cache-control': `public, max-age=${LIST_SECONDS}`,
			'access-control-allow-origin': '*'
		}
	});
}

/** stores an archive the bucket lacks; true when it is there now */
export async function storeArchive(key: string, bucket: R2Bucket): Promise<boolean> {
	const [, year, file] = ARCHIVE.exec(key) ?? [];
	if (!year) return false;
	const found = await fromCtan(year, file);
	if (!found) return false;
	await bucket.put(key, found.body!, { httpMetadata: { contentType: 'application/x-xz' } });
	return true;
}
