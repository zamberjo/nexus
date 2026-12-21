import { AppError } from '../../shared/errors';

/** The Project v2 is already configured in Nexus: to change its mapping, remove it and add it again. */
export class ProjectAlreadyConfiguredError extends AppError {
	readonly kind = 'ProjectAlreadyConfiguredError' as const;
	constructor(readonly projectNodeId: string) {
		super(`project ${projectNodeId} is already configured`);
	}
}
