import DOMPurify from 'dompurify';

/**
 * Sanea el HTML que GitHub genera de un markdown (descripción y comentarios)
 * antes de pintarlo en la webview, que puede llamar a Rust: solo las etiquetas
 * y atributos del markdown, sin scripts, manejadores `on*`, estilos ni URLs
 * que no sean http(s).
 * Las casillas de las listas de tareas se quedan, deshabilitadas.
 */
// Enlaces e imágenes solo http(s). Va en un hook porque ALLOWED_URI_REGEXP
// también se aplica a otros atributos (quitaría `type="checkbox"`).
DOMPurify.addHook('uponSanitizeAttribute', (_node, data) => {
	if ((data.attrName === 'href' || data.attrName === 'src') && !/^https?:\/\//i.test(data.attrValue)) data.keepAttr = false;
});

export function sanitizeGitHubHtml(html: string): string {
	return DOMPurify.sanitize(html, {
		// Solo lo que produce el markdown de GitHub; todo lo demás se quita.
		ALLOWED_TAGS: [
			'a', 'p', 'br', 'hr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'strong', 'b', 'em', 'i', 'del', 's', 'code', 'pre', 'kbd', 'sup', 'sub',
			'blockquote', 'ul', 'ol', 'li', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'img', 'input', 'span', 'div', 'details', 'summary'
		],
		ALLOWED_ATTR: ['href', 'src', 'alt', 'checked', 'type', 'disabled', 'align', 'colspan', 'rowspan', 'open']
	}).replace(/<input(?![^>]*type="checkbox")[^>]*>/gi, '');
}

/** Las casillas que quedan (listas de tareas) no se pueden marcar desde aquí. */
export function disableCheckboxes(root: HTMLElement): void {
	for (const box of root.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')) box.disabled = true;
}
