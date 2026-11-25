import type { IdGeneratorPort } from '#core/shared/id-generator';

/** UUID v4 del `crypto` de la plataforma (webview o Node). */
export class CryptoIds implements IdGeneratorPort {
	next(): string {
		return crypto.randomUUID();
	}
}
