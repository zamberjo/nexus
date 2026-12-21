import { es } from './es';
import { format, lookup, type MessageArgs, type MessageAt, type MessageKey } from './catalog';

/**
 * User-facing text. Spanish is the only language for now; every visible
 * string goes through `t` so another catalog can be added without touching
 * the components. Keys and placeholders are type-checked against `es`.
 */
type Messages = typeof es;
export type Key = MessageKey<Messages>;

export function t<K extends Key>(key: K, ...args: MessageArgs<MessageAt<Messages, K>>): string {
	return format(lookup(es, key), args);
}
