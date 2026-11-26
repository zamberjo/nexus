import { AppError } from '../../shared/errors';

/** El Project v2 ya está configurado en Nexus: para cambiar el mapeo hay que quitarlo y volver a añadirlo. */
export class ProjectAlreadyConfiguredError extends AppError {
	readonly kind = 'ProjectAlreadyConfiguredError' as const;
	constructor(readonly projectNodeId: string) {
		super(`project ${projectNodeId} is already configured`);
	}
}
