/**
 * Shape of a message catalog: nested sections whose leaves are either a
 * string, with `{name}` placeholders and
 * `{count|singular|plural}` choices, or a function for messages that need
 * logic (plurals, optional parts).
 */
export type Message = string | ((...args: never[]) => string);
export interface Catalog {
	readonly [key: string]: Message | Catalog;
}

type Join<A extends string, B extends string> = `${A}.${B}`;

/** Every dotted path to a leaf: `'kanban.empty.title'`. */
export type MessageKey<C> = {
	[K in keyof C & string]: C[K] extends Message ? K : Join<K, MessageKey<C[K]>>;
}[keyof C & string];

/** The leaf at a dotted path. */
export type MessageAt<C, K extends string> = K extends `${infer Head}.${infer Rest}`
	? Head extends keyof C
		? MessageAt<C[Head], Rest>
		: never
	: K extends keyof C
		? C[K]
		: never;

/** Names of the `{placeholders}` in a string message; in `{count|task|tasks}` it is `count`. */
export type Placeholders<S extends string> = S extends `${string}{${infer Slot}}${infer Rest}` ? (Slot extends `${infer Name}|${string}` ? Name : Slot) | Placeholders<Rest> : never;

/** Arguments `t` takes for a message: nothing, a values object, or the function's own arguments. */
export type MessageArgs<M> = M extends (...args: infer A) => string
	? A
	: M extends string
		? [Placeholders<M>] extends [never]
			? []
			: [values: Record<Placeholders<M>, string | number>]
		: never;

/**
 * The shape another language's catalog must have: the same keys, a text where
 * there is a text and a function with the same arguments where there is one.
 * Placeholder names are compared in `languages.test.ts`.
 */
export type Translation<C> = {
	readonly [K in keyof C]: C[K] extends (...args: infer A) => string ? (...args: A) => string : C[K] extends string ? string : Translation<C[K]>;
};

export function lookup(catalog: Catalog, key: string): Message {
	let node: Message | Catalog = catalog;
	for (const part of key.split('.')) {
		if (typeof node !== 'object' || !(part in node)) throw new Error(`missing message ${key}`);
		node = node[part]!;
	}
	if (typeof node === 'object') throw new Error(`${key} is a section, not a message`);
	return node;
}

/**
 * Fills in a message. `{name}` is replaced by its value and
 * `{count|task|tasks}` by one word or the other, as `isOne` says.
 */
export function format(message: Message, args: readonly unknown[], isOne: (n: number) => boolean = (n) => n === 1): string {
	if (typeof message === 'function') return (message as (...a: unknown[]) => string)(...args);
	const values = (args[0] ?? {}) as Record<string, string | number>;
	return message.replace(/\{(\w+)(?:\|([^|{}]*)\|([^|{}]*))?\}/g, (whole, name: string, one?: string, many?: string) => {
		const value = values[name];
		if (value === undefined) return whole;
		if (one === undefined || many === undefined) return String(value);
		return isOne(Number(value)) ? one : many;
	});
}
