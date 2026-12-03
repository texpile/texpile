/** the open mirror folder's own way to suggest an edit, when its remote keeps suggestions itself */
export const mirrorSuggest: { edit: ((rel: string, from: number, to: number, insert: string) => boolean) | null } = { edit: null };
