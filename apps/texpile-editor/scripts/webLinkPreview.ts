// the card a chat app shows for a pasted join link; scrapers read no fragment, so every link gets this one
import type { Plugin } from 'vite';

const TITLE = 'Join a Texpile session';
const DESCRIPTION = 'Edit the shared folder together with its host in your browser. End to end encrypted.';
const IMAGE = 'https://texpile.com/og-image.png?v=2';

export function webLinkPreview(): Plugin {
	const meta = (key: string, content: string) => ({ tag: 'meta', attrs: { property: key, content }, injectTo: 'head' as const });
	return {
		name: 'web-link-preview',
		transformIndexHtml: () => [
			{ tag: 'meta', attrs: { name: 'description', content: DESCRIPTION }, injectTo: 'head' },
			meta('og:site_name', 'Texpile'),
			meta('og:type', 'website'),
			meta('og:url', 'https://join.texpile.com/'),
			meta('og:title', TITLE),
			meta('og:description', DESCRIPTION),
			meta('og:image', IMAGE),
			meta('og:image:width', '1200'),
			meta('og:image:height', '630'),
			meta('twitter:card', 'summary_large_image'),
			meta('twitter:title', TITLE),
			meta('twitter:description', DESCRIPTION),
			meta('twitter:image', IMAGE)
		]
	};
}
