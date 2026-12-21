import { redirect } from '@sveltejs/kit';

// `/settings` (Ctrl+,) opens the first subpage.
export function load(): never {
	redirect(307, '/settings/apariencia');
}
