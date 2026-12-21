import { err, ok, type Result } from '#core/shared/result';
import { StorageError } from '#core/shared/errors';
import type { SqlRow } from './sql-database';

/**
 * Typed row reader. If a column does not have the expected type (corrupt row
 * or schema drift) it records the first problem and returns a placeholder, so
 * the mapping does not have to check column by column: `readRow` turns that
 * problem into a `StorageError` at the end.
 */
export class RowReader {
	private problem: string | null = null;

	constructor(private readonly row: SqlRow) {}

	text(column: string): string {
		const value = this.row[column];
		return typeof value === 'string' ? value : this.fail(column, 'text', '');
	}

	textOrNull(column: string): string | null {
		const value = this.row[column];
		if (value === null) return null;
		return typeof value === 'string' ? value : this.fail(column, 'text or null', null);
	}

	int(column: string): number {
		const value = this.row[column];
		return typeof value === 'number' && Number.isSafeInteger(value) ? value : this.fail(column, 'integer', 0);
	}

	intOrNull(column: string): number | null {
		const value = this.row[column];
		if (value === null) return null;
		return typeof value === 'number' && Number.isSafeInteger(value) ? value : this.fail(column, 'integer or null', null);
	}

	get error(): string | null {
		return this.problem;
	}

	private fail<T>(column: string, expected: string, fallback: T): T {
		this.problem ??= `column "${column}" is not ${expected} (got ${JSON.stringify(this.row[column] ?? 'missing')})`;
		return fallback;
	}
}

export function readRow<T>(table: string, row: SqlRow, map: (r: RowReader) => T): Result<T, StorageError> {
	const reader = new RowReader(row);
	const value = map(reader);
	return reader.error === null ? ok(value) : err(new StorageError(`corrupt row in ${table}: ${reader.error}`));
}
