import { locale, t } from './i18n';

/** Any Monday: only the names of the days that follow it are used. */
const MONDAY = Date.UTC(2024, 0, 1);
const DAY_MS = 86_400_000;
const nameOf = (index: number) => new Date(MONDAY + index * DAY_MS).toLocaleDateString(locale, { weekday: 'long', timeZone: 'UTC' });

export const WEEKDAYS = t('detail.datePicker.weekdays').split(',').map((initial, index) => ({ index, initial, name: nameOf(index) }));

export function weekdaysLabel(weekdays: readonly number[]): string {
	const key = weekdays.join('');
	if (key === '0123456') return t('settings.blocks.everyDay');
	if (key === '01234') return t('settings.blocks.workingDays');
	return weekdays.map((d) => WEEKDAYS[d]!.initial).join(' ');
}
