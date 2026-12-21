import { browser, expect } from '@wdio/globals';
import type { FakeProjectItem } from '../../support/fake-github';
import { sprintBoard } from '../../support/fake-projects';
import { KEY, allByTestId, byTestId, clickRowAction, connectGitHub, fakeGitHub, textsOf, appReady } from '../support';

function issue(number: number, status: string, extra: Record<string, string | number> = {}): FakeProjectItem {
	return {
		id: `PVTI_${number}`,
		content: { type: 'Issue', id: `I_${number}`, number, title: `Issue ${number}`, repository: 'acme/api', assignees: ['octo-nexus'] },
		values: { PVTSSF_status: status, ...extra }
	};
}

const text = async (el: WebdriverIO.Element) => String(await el.getProperty('textContent')).trim();

/**
 * Card titles of each column, keyed by column name. Read in a single call:
 * the board repaints when a sync finishes, and reading it element by element
 * can hit cards that no longer exist.
 */
async function board(): Promise<Record<string, string[]>> {
	return browser.execute(() => {
		const result: Record<string, string[]> = {};
		for (const column of document.querySelectorAll('[data-testid="kanban-column"]')) {
			const name = column.querySelector('[data-testid="kanban-column-name"]')?.textContent?.trim() ?? '';
			result[name] = [...column.querySelectorAll('[data-testid="kanban-card-title"]')].map((t) => t.textContent?.trim() ?? '');
		}
		return result;
	});
}

async function cardOf(number: number) {
	for (const el of await allByTestId('kanban-card')) {
		if ((await text(await el.$('[data-testid="kanban-card-title"]'))) === `Issue ${number}`) return el;
	}
	throw new Error(`no card for Issue ${number}`);
}

async function expectInGitHub(itemId: string, optionId: string): Promise<void> {
	await browser.waitUntil(async () => fakeGitHub().itemValue(itemId, 'PVTSSF_status') === optionId, {
		timeoutMsg: `GitHub never moved ${itemId} to ${optionId}`
	});
}

/** A Project's Kanban: GitHub columns, moving cards with mouse and keyboard, and the move reaching GitHub. */
describe('Kanban', () => {
	it('without Projects it invites you to add one in Settings', async () => {
		await appReady();
		await byTestId('nav-kanban').click();
		await expect(byTestId('kanban-empty')).toBeDisplayed();
		await byTestId('nav-home').click();
	});

	it('shows the Project columns with their tasks', async () => {
		const github = fakeGitHub();
		github.acceptToken('ghp_e2e_kanban', { login: 'octo-nexus', name: null });
		github.addProject(sprintBoard);
		// Issue 1 has priority P1 and a Sprint: the card shows them as a flag and a chip.
		github.addItem('PVT_sprint', issue(1, 'opt_todo', { PVTSSF_priority: 'opt_p1', PVTIF_sprint: 'Sprint 24' }));
		github.addItem('PVT_sprint', issue(2, 'opt_doing'));
		github.addItem('PVT_sprint', issue(3, 'opt_todo'));
		await connectGitHub('ghp_e2e_kanban');
		await byTestId('project-add').click();
		await expect(browser.$$('[data-testid="project-select"] option')).toBeElementsArrayOfSize(2);
		await byTestId('project-select').selectByAttribute('value', 'PVT_sprint');
		await expect(byTestId('field-status')).toHaveValue('PVTSSF_status');
		await byTestId('project-save').click();
		await byTestId('project-sync').click();
		await expect(byTestId('project-sync-result')).toHaveText(expect.stringContaining('3 nuevas'));

		// The Project appears in the sidebar and leads to its board.
		await expect(allByTestId('nav-project')).toBeElementsArrayOfSize(1);
		expect(await textsOf('nav-project')).toEqual(['acme · Sprint board']);
		await byTestId('nav-project').click();
		await browser.waitUntil(async () => new URL(await browser.getUrl()).searchParams.has('project'));
		// Done is excluded by the default filter: it isn't synced or shown.
		await expect(allByTestId('kanban-column')).toBeElementsArrayOfSize(2);
		expect(await board()).toEqual({ Todo: ['Issue 1', 'Issue 3'], 'In Progress': ['Issue 2'] });
		expect(await textsOf('kanban-column-count')).toEqual(['2', '1']);
		await expect(byTestId('kanban-toggle-excluded')).toHaveText('Mostrar 1 columna sin sincronizar');
	});

	it('the card shows the priority as a flag and the short Sprint; the column, the estimate total', async () => {
		const card = await cardOf(1);
		await expect(card.$('[data-testid="priority-glyph"]')).toHaveText('P1');
		await expect(card.$('[data-testid="kanban-card-sprint"]')).toHaveText('S24');
		expect(await textsOf('kanban-column-estimate')).toEqual(['0m', '0m']);
	});

	it('unsynced columns can be shown, with their notice, and hidden again; the choice is remembered', async () => {
		await byTestId('kanban-toggle-excluded').click();
		// Done starts collapsed into a tab; a click expands it.
		await expect(allByTestId('kanban-column')).toBeElementsArrayOfSize(2);
		await expect(byTestId('kanban-column-tab')).toBeDisplayed();
		await byTestId('kanban-column-tab').click();
		await expect(allByTestId('kanban-column')).toBeElementsArrayOfSize(3);
		expect(await textsOf('kanban-column-name')).toEqual(['Todo', 'In Progress', 'Done']);
		await expect(allByTestId('kanban-excluded')).toBeElementsArrayOfSize(1);
		await browser.refresh();
		await expect(byTestId('kanban-column-tab')).toBeDisplayed();
		await byTestId('kanban-toggle-excluded').click();
		await expect(allByTestId('kanban-column')).toBeElementsArrayOfSize(2);
		await expect(byTestId('kanban-column-tab')).not.toExist();
	});

	it('columns collapse and expand from the legend', async () => {
		await browser.$('[data-testid="kanban-legend-column"][data-option-id="opt_doing"]').click();
		await expect(allByTestId('kanban-column')).toBeElementsArrayOfSize(1);
		await expect(byTestId('kanban-column-tab')).toBeDisplayed();
		await browser.$('[data-testid="kanban-legend-column"][data-option-id="opt_doing"]').click();
		await expect(allByTestId('kanban-column')).toBeElementsArrayOfSize(2);
	});

	it('moving a card with › changes its column and moves it on GitHub', async () => {
		await clickRowAction('card-right', await cardOf(1));
		await browser.waitUntil(async () => (await board())['In Progress']?.includes('Issue 1') === true);
		await expectInGitHub('PVTI_1', 'opt_doing');
	});

	it('with the keyboard: Alt+← and Alt+→ on the focused card', async () => {
		// Focus by script: a click on the card could land on its link and open the detail.
		await browser.execute(() => {
			const cards = [...document.querySelectorAll<HTMLElement>('[data-testid="kanban-card"]')];
			cards.find((c) => c.textContent?.includes('Issue 3'))?.focus();
		});
		// Without Alt, the arrow no longer moves the card.
		await browser.keys(KEY.arrowRight);
		await browser.pause(400);
		expect((await board()).Todo).toContain('Issue 3');
		await browser.keys([KEY.alt, KEY.arrowRight]);
		await browser.waitUntil(async () => (await board())['In Progress']?.includes('Issue 3') === true);
		await expectInGitHub('PVTI_3', 'opt_doing');
		// The sync that pushes the change repaints the board: focus again before the next key.
		await browser.execute(() => {
			const cards = [...document.querySelectorAll<HTMLElement>('[data-testid="kanban-card"]')];
			cards.find((c) => c.textContent?.includes('Issue 3'))?.focus();
		});
		await browser.keys([KEY.alt, KEY.arrowLeft]);
		await browser.waitUntil(async () => (await board()).Todo?.includes('Issue 3') === true);
		await expectInGitHub('PVTI_3', 'opt_todo');
	});

	it('Ctrl+↵ times the focused card', async () => {
		await browser.execute(() => {
			const cards = [...document.querySelectorAll<HTMLElement>('[data-testid="kanban-card"]')];
			cards.find((c) => c.textContent?.includes('Issue 2'))?.focus();
		});
		await browser.keys([KEY.ctrl, KEY.enter]);
		await browser.waitUntil(async () => String(await byTestId('timer-task').getProperty('textContent')).includes('Issue 2'), { timeoutMsg: 'Ctrl+Enter did not start the timer' });
		await expect((await cardOf(2)).$('[data-testid="kanban-card-running"]')).toExist();
	});
});
