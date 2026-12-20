// the shared themes, from static/themes/index.json, which the landing workflow builds from github.com/texpile/themes
export type GalleryTheme = { name: string; label: string; author: string; description: string };

const found = import.meta.glob<{ themes: GalleryTheme[] }>('/static/themes/index.json', { eager: true, import: 'default' });

export const galleryThemes: GalleryTheme[] = Object.values(found)[0]?.themes ?? [];
