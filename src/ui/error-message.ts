import type { AppError } from '#core/shared/errors';

/** Mensaje para el usuario de cualquier error tipado del core. */
export function errorMessage(error: AppError): string {
	switch (error.kind) {
		case 'ValidationError':
			return `Dato no válido: ${error.message}`;
		case 'GitHubAuthError':
			return 'GitHub ha rechazado el token. Comprueba que no haya caducado y que tenga los permisos read:project y repo.';
		case 'GitHubNotConnectedError':
			return 'Conecta tu cuenta de GitHub en Ajustes.';
		case 'GitHubRateLimitError': {
			const resetsAt = (error as AppError & { resetsAtEpochMs: number }).resetsAtEpochMs;
			return `GitHub ha limitado las peticiones. Vuelve a intentarlo a partir de las ${new Date(resetsAt).toLocaleTimeString()}.`;
		}
		case 'NetworkError':
			return 'No se puede conectar con GitHub. Revisa tu conexión a internet.';
		case 'GitHubApiError':
			return `GitHub ha respondido algo inesperado: ${error.message}`;
		case 'ProjectAlreadyConfiguredError':
			return 'Ese Project ya está configurado. Quítalo antes si quieres cambiar su mapeo.';
		case 'NotFoundError':
			return 'No se encuentra: puede que se haya borrado o que el token ya no tenga acceso.';
		case 'StorageError':
			return `No se ha podido guardar en este equipo: ${error.message}`;
		default:
			return error.message;
	}
}
