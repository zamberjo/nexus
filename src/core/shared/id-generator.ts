/**
 * Puerto de generación de identificadores (UUID v4/v7 en el adaptador).
 * El core no depende de `crypto.randomUUID` para seguir siendo portable.
 */
export interface IdGeneratorPort {
	next(): string;
}
