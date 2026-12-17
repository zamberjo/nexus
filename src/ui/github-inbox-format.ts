import type { InboxGroup, InboxItem, InboxReason } from '#core/application/github-inbox/inbox-items';

/** Textos y tono de cada grupo del Inbox, en su orden (1–4). */
export const GROUP_INFO: Readonly<Record<InboxGroup, { title: string; chip: string; nav: string; subtitle: string; number: number }>> = {
	asks: { title: 'Me piden algo', chip: 'Me piden algo', nav: 'Me piden algo', subtitle: 'Respóndelo hoy', number: 1 },
	my_prs: { title: 'Mis PRs que necesitan acción', chip: 'Mis PRs', nav: 'Mis PRs', subtitle: 'Desbloquéalas para avanzar', number: 2 },
	waiting: { title: 'Borradores y esperando review', chip: 'Esperando', nav: 'Esperando review', subtitle: 'Cuánto llevan esperando', number: 3 },
	following: { title: 'Seguimiento', chip: 'Seguimiento', nav: 'Seguimiento', subtitle: 'Hilos y repos que sigues', number: 4 }
};

export type ReasonTone = 'accent' | 'err' | 'warn' | 'ok' | 'neutral';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Días enteros de espera desde `since`. */
export function waitingDays(sinceEpochMs: number, nowEpochMs: number): number {
	return Math.max(0, Math.floor((nowEpochMs - sinceEpochMs) / DAY_MS));
}

/** Chip del motivo: texto literal del diseño y su tono. «Esperando review» escala a aviso a los 3 días y a error a los 5. */
export function reasonChip(item: InboxItem, nowEpochMs: number): { text: string; tone: ReasonTone } {
	const r: InboxReason = item.reason;
	switch (r.kind) {
		case 'review_requested':
			return { text: r.team === null ? 'Review pedida a ti' : `Review pedida a @${r.team}`, tone: 'accent' };
		case 'mentioned':
			return { text: item.kind === 'issue' ? 'Te mencionó en una issue' : 'Te mencionó en una PR', tone: 'accent' };
		case 'assigned':
			return { text: 'Te asignó la issue', tone: 'accent' };
		case 'changes_requested':
			return { text: 'Cambios pedidos', tone: 'err' };
		case 'checks_failed':
			return { text: r.check === null ? 'Checks en rojo' : `Checks en rojo: ${r.check}`, tone: 'err' };
		case 'conflict':
			return { text: `Conflicto de merge con ${r.base}`, tone: 'err' };
		case 'approved':
			return { text: 'Aprobada · lista para mergear', tone: 'ok' };
		case 'unanswered':
			return { text: r.count === 1 ? '1 comentario sin responder' : `${r.count} comentarios sin responder`, tone: 'warn' };
		case 'draft':
			return { text: 'Borrador', tone: 'neutral' };
		case 'waiting_review': {
			const days = waitingDays(r.sinceEpochMs, nowEpochMs);
			return { text: days === 0 ? 'Esperando review · hoy' : `Esperando review · ${days} d`, tone: days >= 5 ? 'err' : days >= 3 ? 'warn' : 'neutral' };
		}
		case 'thread':
			return { text: 'Hilo que sigues · novedades', tone: 'neutral' };
		case 'repo_release':
			return { text: 'Repo seguido · releases', tone: 'neutral' };
		case 'repo_pr_opened':
			return { text: 'Repo seguido · PR nueva', tone: 'neutral' };
		case 'repo_pr_merged':
			return { text: 'Repo seguido · fusionada', tone: 'neutral' };
		case 'repo_issue_opened':
			return { text: 'Repo seguido · issue nueva', tone: 'neutral' };
		case 'search':
			return { text: item.kind === 'issue' ? 'Issue' : 'PR', tone: 'neutral' };
	}
}

/** Frase de «Por qué lo ves» del detalle. */
export function whyText(item: InboxItem): string {
	const who = item.actor === null ? 'Alguien' : `@${item.actor}`;
	switch (item.reason.kind) {
		case 'review_requested':
			return item.reason.team === null ? `${who} te pidió revisar esta PR` : `${who} pidió review a @${item.reason.team}, uno de tus equipos`;
		case 'mentioned':
			return `${who} te mencionó`;
		case 'assigned':
			return `${who} te asignó esta issue`;
		case 'changes_requested':
			return `${who} pidió cambios en tu PR`;
		case 'checks_failed':
			return 'Los checks de tu PR están en rojo';
		case 'conflict':
			return `Tu PR tiene conflictos con ${item.reason.base}`;
		case 'approved':
			return 'Tu PR está aprobada y lista para mergear';
		case 'unanswered':
			return 'Tienes comentarios de review sin responder';
		case 'draft':
			return 'Es un borrador tuyo';
		case 'waiting_review':
			return 'Tu PR espera review';
		case 'thread':
			return 'Sigues este hilo y tiene novedades';
		case 'repo_release':
		case 'repo_pr_opened':
		case 'repo_pr_merged':
		case 'repo_issue_opened':
			return `Sigues ${item.repository}`;
		case 'search':
			return 'Sale en la búsqueda guardada';
	}
}

/** Antigüedad corta: «ahora», «14 min», «2 h», «5 d». */
export function age(atEpochMs: number, nowEpochMs: number): string {
	const minutes = Math.max(0, Math.floor((nowEpochMs - atEpochMs) / 60_000));
	if (minutes < 1) return 'ahora';
	if (minutes < 60) return `${minutes} min`;
	const hours = Math.floor(minutes / 60);
	if (hours < 24) return `${hours} h`;
	return `${Math.floor(hours / 24)} d`;
}

/** Referencia que enseña la fila: `owner/repo#n`, o `owner/repo · tag` en una release. */
export function refOf(item: InboxItem): string {
	return item.number === null ? `${item.repository} · ${item.key.split('@')[1] ?? ''}` : `${item.repository}#${item.number}`;
}

export interface SnoozeOption {
	readonly label: string;
	/** `null`: hay que elegir fecha y hora. */
	readonly at: number | null;
}

/**
 * Opciones de «Posponer» en hora local: esta tarde a las 17:00 (si aún no han
 * dado), mañana a las 09:00, el lunes que viene a las 09:00 y elegir.
 */
export function snoozeOptions(now: Date): readonly SnoozeOption[] {
	const at = (days: number, hour: number) => {
		const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, hour, 0, 0, 0);
		return d.getTime();
	};
	const options: SnoozeOption[] = [];
	if (now.getHours() < 17) options.push({ label: 'Esta tarde · 17:00', at: at(0, 17) });
	options.push({ label: 'Mañana · 09:00', at: at(1, 9) });
	const toMonday = ((8 - now.getDay()) % 7) || 7;
	options.push({ label: 'La semana que viene · lun 09:00', at: at(toMonday, 9) });
	options.push({ label: 'Elegir fecha y hora…', at: null });
	return options;
}

/** «99+» a partir de 100. */
export function badge(count: number): string {
	return count > 99 ? '99+' : String(count);
}

/** Cuándo vuelve un pospuesto: «hoy a las 17:00», «mañana a las 09:00» o «lun 21 dic a las 09:00». */
export function returnsAt(untilEpochMs: number, now: Date): string {
	const until = new Date(untilEpochMs);
	const clock = `${String(until.getHours()).padStart(2, '0')}:${String(until.getMinutes()).padStart(2, '0')}`;
	const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
	const days = Math.round((startOf(until) - startOf(now)) / 86_400_000);
	if (days === 0) return `hoy a las ${clock}`;
	if (days === 1) return `mañana a las ${clock}`;
	return `${until.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' })} a las ${clock}`;
}
