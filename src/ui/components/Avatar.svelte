<script lang="ts">
	// Persona de GitHub: iniciales sobre un tinte estable por login (sin descargar avatares: la app funciona sin red).
	let { login, size = 20 }: { login: string; size?: number } = $props();
	const TONES = ['--nx-lb-blue', '--nx-lb-purple', '--nx-lb-teal', '--nx-lb-orange', '--nx-lb-pink', '--nx-lb-green'];
	const tone = $derived(`var(${TONES[[...login].reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) >>> 0, 7) % TONES.length]})`);
	const initials = $derived(
		login
			.split(/[-_.]/)
			.filter((p) => p !== '')
			.slice(0, 2)
			.map((p) => p[0]!.toUpperCase())
			.join('') || login.slice(0, 2).toUpperCase()
	);
</script>

<span
	class="inline-flex flex-none items-center justify-center rounded-full border font-semibold"
	style="width: {size}px; height: {size}px; font-size: {Math.round(size * 0.42)}px; background: color-mix(in srgb, {tone} 20%, var(--nx-surface)); color: {tone}; border-color: color-mix(in srgb, {tone} 35%, transparent)"
	data-tip="@{login}"
	data-testid="avatar"
	data-login={login}>{initials}</span
>
