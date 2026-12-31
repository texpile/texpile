// Pasting a join link used to fall through to normalizeShareCode, which stripped the URL to its
// letters and produced a full-length code that was simply wrong ("HTTPS-JOINT-EXPIL-...").
import { describe, it, expect } from 'vitest';
import { generateCloudCode } from '$lib/collab/e2e/shareCode';
import { appLinkFor, joinLinkFor, projectLinkFor, targetFromJoinLink } from '$lib/collab/joinLink.svelte';

const CODE = 'ABCDE-FGHJK-MNPQR-STVWX-YZ234-5';
const RAW = 'ABCDEFGHJKMNPQRSTVWXYZ2345';

describe('targetFromJoinLink', () => {
	it('resolves the code out of a link, with or without a protocol', () => {
		const session = { code: RAW, cloud: false, server: '' };
		expect(targetFromJoinLink(joinLinkFor(CODE))).toEqual(session);
		expect(targetFromJoinLink('join.texpile.com/#' + CODE)).toEqual(session);
		expect(targetFromJoinLink('http://127.0.0.1:5174/#' + CODE)).toEqual(session);
		// the desktop scheme uses a path, not a fragment: some OS handoffs drop everything after #
		expect(targetFromJoinLink('texpile://join/' + CODE)).toEqual(session);
	});

	it('tells the link of a shared project apart, on the web and in the desktop hand-off', () => {
		const cloud = { code: RAW, cloud: true, server: '' };
		expect(targetFromJoinLink('https://join.texpile.com/#project/' + CODE)).toEqual(cloud);
		expect(targetFromJoinLink(appLinkFor(cloud, 'Ann'))).toEqual(cloud);
	});

	it('keeps the whole code of the link to a shared project, which is longer than a session code', () => {
		const code = generateCloudCode();
		const cloud = { code, cloud: true, server: '' };
		expect(targetFromJoinLink(projectLinkFor(code, ''))).toEqual(cloud);
		expect(targetFromJoinLink(appLinkFor(cloud, 'Ann'))).toEqual(cloud);
		expect(targetFromJoinLink(code)).toEqual(cloud);
	});

	it('reads the self-hosted server out of a link, and nothing that is not an address', () => {
		const code = generateCloudCode();
		for (const server of ['texpile.physics.example.edu', 'localhost:8799']) {
			const target = { code, cloud: true, server };
			expect(targetFromJoinLink(projectLinkFor(code, server))).toEqual(target);
			expect(targetFromJoinLink(appLinkFor(target, 'Ann'))).toEqual(target);
		}
		expect(targetFromJoinLink(`texpile://join/ann@example.edu/${code}`)).toBe(null);
		expect(targetFromJoinLink(`texpile://join/example.edu/${RAW}`)).toBe(null);
	});

	// anything it does not recognise has to fall through, or typing a code by hand breaks
	it('declines a bare code, a partial one, and a link with no code in it', () => {
		expect(targetFromJoinLink(CODE)).toBe(null);
		expect(targetFromJoinLink('https://join.texpile.com/#ABCDE')).toBe(null);
		expect(targetFromJoinLink('https://join.texpile.com/')).toBe(null);
	});
});
