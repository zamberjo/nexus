import type { IdGeneratorPort } from '#core/shared/id-generator';

/** UUID v4 from the platform's `crypto` (webview or Node). */
export class CryptoIds implements IdGeneratorPort {
	next(): string {
		return crypto.randomUUID();
	}
}
