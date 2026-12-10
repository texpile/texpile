// the browser guest's stand-in for the desktop bridge's prepareGuestPreview: the page goes to a sandboxed frame by postMessage
import { prepareGuestPreviewPage } from '../../../../../../../electron/src/typstPreviewPage';

const PAGE_CHANNEL = 'texpile-preview-page';
let preparedPage: string | null = null;

export async function prepareWebGuestPreview(
	html: string,
	background: string,
	foreground: string,
	scrollbarThumb: string,
	scrollbarRadius: number,
	dark: boolean
): Promise<{ ok: boolean; url?: string; error?: string }> {
	try {
		preparedPage = prepareGuestPreviewPage(html, { background, foreground, scrollbarThumb, scrollbarRadius, dark });
		return { ok: true, url: './typst-preview.html' };
	} catch (e) {
		return { ok: false, error: e instanceof Error ? e.message : String(e) };
	}
}

export function releaseWebGuestPreview(): void {
	preparedPage = null;
}

/** answers the frame's ask for its page; true when the message was that ask */
export function sendWebGuestPage(e: MessageEvent, frame: HTMLIFrameElement | null): boolean {
	if (e.data?.channel !== PAGE_CHANNEL) return false;
	if (preparedPage && frame?.contentWindow && e.source === frame.contentWindow)
		frame.contentWindow.postMessage({ channel: PAGE_CHANNEL, html: preparedPage }, '*');
	return true;
}
