const THEME_LINK = /^texpile:\/\/theme\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/i;

/** the theme a texpile://theme/<name> link from texpile.com/themes names */
export function themeFromLink(url: string): string | null {
	return THEME_LINK.exec(url.trim())?.[1].toLowerCase() ?? null;
}
