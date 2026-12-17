import { redirect } from '@sveltejs/kit';

// `/settings` (Ctrl+,) abre la primera subpágina.
export function load(): never {
	redirect(307, '/settings/apariencia');
}
