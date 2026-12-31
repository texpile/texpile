// the demo's session host, run by the page itself: the guest editor edits a folder that lives in memory
import * as Y from 'yjs';
import { deleteDocPath, moveDocPath, readDocFile, writeDocFile, type BlobStore } from '$lib/collab/docFiles';
import { browserCompile } from '$lib/collab/compile/browserCompile.svelte';
import { collabGuest } from '$lib/collab/guestStore.svelte';
import { commentLogOf, CollabSession, metaOf } from '$lib/collab/session';
import type { Transport } from '$lib/collab/transport';
import { SyncTexData } from '$lib/browserTex/syncTexData';
import { PROJECT_ROOT } from '$lib/browserTex/warmTex';
import { toaster } from '$lib/modals/toaster-svelte';
import { m } from '$lib/paraglide/messages';
import { updateLayout } from '$lib/storage/layout';
import { cropPictures, warmFigureEngine } from './readyPictures';
import { demoMain } from './demoMainFile.svelte';
import { guideComments } from './guideComments';

const DRAWING = 'ducks.tikz';
// web/sample, which build:web copies beside the page
const FILES = [
	'demo.bib',
	'demo.tex',
	'demo.typ',
	DRAWING,
	'figures/CO_OH.pdf',
	'figures/C_O_av_te.pdf',
	'figures/EW_stellarage.jpeg',
	'figures/Figure_dust_ALMA.pdf',
	'figures/Figure_oiii_SFR_ALMA.pdf',
	'figures/Figure_spec_ALMA.pdf',
	'figures/GS-z14_pos_neg_peaks.pdf',
	'figures/appendix_b.jpeg',
	'figures/o33o3hb_zd05.pdf',
	'figures/o33o3hb_zd2.pdf',
	'figures/prospector.pdf',
	'figures/waves.png',
	'galaxy.bib',
	'galaxy.tex',
	'tikzducks.sty'
];

// the paper is on screen by then
const SETTLED_MS = 1500;

async function sample(rel: string): Promise<Uint8Array> {
	const response = await fetch(`/sample/${rel}`);
	if (!response.ok) throw new Error(`${rel}: ${response.status}`);
	return new Uint8Array(await response.arrayBuffer());
}

function utf8(bytes: Uint8Array): string {
	return new TextDecoder().decode(bytes);
}

function inPageTransports(): [host: Transport, guest: Transport] {
	const host: Transport = { send() {}, close() {}, onMessage: null, onNotice: null, onStatus: null };
	const guest: Transport = { ...host };
	host.send = (frame) => queueMicrotask(() => guest.onMessage?.(frame, true));
	guest.send = (frame) => queueMicrotask(() => host.onMessage?.(frame, false));
	return [host, guest];
}

function memoryStore(): BlobStore {
	const blobs: Uint8Array[] = [];
	return { writeBlob: async (bytes) => String(blobs.push(bytes) - 1), readBlob: async (hash) => blobs[Number(hash)] };
}

function tellNothingIsSaved(): void {
	toaster.info({
		title: m.demo_not_saved(),
		description: m.demo_full_experience(),
		duration: Infinity,
		action: { label: m.web_get_desktop(), onClick: () => window.open('https://texpile.com/download', '_blank', 'noopener') }
	});
}

export async function openSampleFolder(): Promise<void> {
	// room for the comments beside the text on a laptop screen
	updateLayout({ pdfPaneOpen: true, pdfPaneFraction: 0.325, sidebarWidth: 236 });
	const doc = new Y.Doc();
	const store = memoryStore();
	const [pdf, syncTex, ...contents] = await Promise.all(['demo.pdf', 'demo.synctex.txt', ...FILES].map(sample));
	for (const [i, bytes] of contents.entries()) await writeDocFile(doc, store, FILES[i], bytes);
	const [paper, ducks] = ['demo.tex', DRAWING].map((name) => utf8(contents[FILES.indexOf(name)]));
	commentLogOf(doc).push(guideComments('demo.tex', paper));
	metaOf(doc).set('mainFile', 'demo.tex');
	metaOf(doc).set('pdfName', 'demo.pdf');
	metaOf(doc).set('folderName', 'Samples');

	const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
	const [hostEnd, guestEnd] = inPageTransports();
	const host: CollabSession = new CollabSession({
		doc,
		transport: hostEnd,
		key,
		role: 'host',
		user: { name: 'Texpile', color: '#808080' },
		events: {
			onBlobRequest: (name, from) => {
				if (!name.startsWith('f:')) return;
				void readDocFile(doc, store, name.slice(2)).then((file) => file && host.sendBlob(name, file.rev, file.bytes, from));
			},
			onUpload: (rel, bytes) => void writeDocFile(doc, store, rel, bytes),
			onControl: (payload) => {
				if (payload.kind !== 'file-op') return;
				if (payload.op === 'delete') deleteDocPath(doc, payload.from);
				else if (payload.to) moveDocPath(doc, payload.from, payload.to);
				if (metaOf(doc).get('mainFile') !== payload.from) return;
				if (payload.op !== 'delete' && payload.to) metaOf(doc).set('mainFile', payload.to);
				else {
					demoMain.chosen = false;
					metaOf(doc).delete('mainFile');
				}
			}
		}
	});
	host.awareness.setLocalState({ role: 'host' });
	// the paper opens as if this page had just compiled it, its drawings with it
	browserCompile.show('demo.tex', pdf, {
		syncTex: new SyncTexData(utf8(syncTex), PROJECT_ROOT),
		texts: { 'demo.tex': paper, [DRAWING]: ducks }
	});
	await Promise.all([cropPictures('demo.tex', paper), cropPictures(DRAWING, ducks)]);
	collabGuest.joinInPage(guestEnd, key);
	hostEnd.onStatus?.('connected');
	guestEnd.onStatus?.('connected');
	setTimeout(() => void warmFigureEngine(DRAWING, ducks), SETTLED_MS);
	tellNothingIsSaved();
}
