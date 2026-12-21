import DOMPurify from 'dompurify';

/**
 * Sanitizes the HTML GitHub renders from markdown (description and comments)
 * before drawing it in the webview, which can call into Rust: only markdown's
 * tags and attributes, no scripts, `on*` handlers, styles or non-http(s) URLs.
 * Task-list checkboxes stay, disabled.
 */
// Links and images only http(s). It goes in a hook because ALLOWED_URI_REGEXP
// also applies to other attributes (it would strip `type="checkbox"`).
DOMPurify.addHook('uponSanitizeAttribute', (_node, data) => {
	if ((data.attrName === 'href' || data.attrName === 'src') && !/^https?:\/\//i.test(data.attrValue)) data.keepAttr = false;
});

export function sanitizeGitHubHtml(html: string): string {
	return DOMPurify.sanitize(html, {
		// Only what GitHub's markdown produces; everything else is removed.
		ALLOWED_TAGS: [
			'a', 'p', 'br', 'hr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'strong', 'b', 'em', 'i', 'del', 's', 'code', 'pre', 'kbd', 'sup', 'sub',
			'blockquote', 'ul', 'ol', 'li', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'img', 'input', 'span', 'div', 'details', 'summary'
		],
		ALLOWED_ATTR: ['href', 'src', 'alt', 'checked', 'type', 'disabled', 'align', 'colspan', 'rowspan', 'open']
	}).replace(/<input(?![^>]*type="checkbox")[^>]*>/gi, '');
}

/** The remaining checkboxes (task lists) cannot be ticked from here. */
export function disableCheckboxes(root: HTMLElement): void {
	for (const box of root.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')) box.disabled = true;
}
