/**
 * Pieces of a text with the parts matching the search marked, to highlight
 * them in the palette. Case-insensitive; with no search, the whole text
 * unmarked.
 */
export function paletteMarks(text: string, query: string): readonly { text: string; hit: boolean }[] {
	const needle = query.trim().toLowerCase();
	if (needle === '') return [{ text, hit: false }];
	const parts: { text: string; hit: boolean }[] = [];
	const lower = text.toLowerCase();
	let from = 0;
	for (let at = lower.indexOf(needle); at !== -1; at = lower.indexOf(needle, at + needle.length)) {
		if (at > from) parts.push({ text: text.slice(from, at), hit: false });
		parts.push({ text: text.slice(at, at + needle.length), hit: true });
		from = at + needle.length;
	}
	if (from < text.length) parts.push({ text: text.slice(from), hit: false });
	return parts;
}
