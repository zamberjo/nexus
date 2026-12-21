/**
 * Id generation port (UUID v4/v7 in the adapter). The core doesn't depend on
 * `crypto.randomUUID`, to stay portable.
 */
export interface IdGeneratorPort {
	next(): string;
}
