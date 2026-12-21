import { err, ok, type Result } from '../../shared/result';
import { ValidationError } from '../../shared/errors';
import type { ProjectOwnerType } from './github-project-config';

/** Owner and number of a Project v2, taken from its URL. */
export interface ProjectLocator {
	readonly ownerType: ProjectOwnerType;
	readonly ownerLogin: string;
	readonly number: number;
}

const URL_RE = /^(?:https?:\/\/)?(?:www\.)?github\.com\/(orgs|users)\/([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))\/projects\/(\d+)(?:[/?#].*)?$/i;

/**
 * Accepts a Project v2 URL as the browser copies it, view and filter
 * included: `https://github.com/orgs/acme/projects/14/views/2?filterQuery=…`
 * or `https://github.com/users/octo/projects/1`.
 */
export function parseProjectUrl(text: string): Result<ProjectLocator, ValidationError> {
	const match = URL_RE.exec(text.trim());
	if (match === null) {
		return err(new ValidationError('projectUrl', 'expected https://github.com/orgs/<org>/projects/<n> or https://github.com/users/<user>/projects/<n>'));
	}
	const number = Number(match[3]);
	if (!Number.isSafeInteger(number) || number < 1) return err(new ValidationError('projectUrl', 'invalid project number'));
	return ok({ ownerType: match[1]!.toLowerCase() === 'orgs' ? 'organization' : 'user', ownerLogin: match[2]!, number });
}
