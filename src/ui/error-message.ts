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
			if (/not accessible by (personal access|integration)/i.test(error.message)) {
				return 'El token no tiene permiso para leer esto en GitHub. Con un token clásico necesita read:project y repo; con uno de grano fino, acceso a la organización y su permiso «Projects».';
			}
			if (/empty or invalid response|^HTTP 50[234]\b/i.test(error.message)) {
				return 'GitHub no ha podido responder a tiempo (lo ha intentado varias veces). Vuelve a sincronizar en un rato.';
			}
			return `GitHub ha respondido algo inesperado: ${error.message}`;
		case 'ProjectAlreadyConfiguredError':
			return 'Ese Project ya está configurado. Quítalo antes si quieres cambiar su mapeo.';
		case 'NotFoundError':
			return 'No se encuentra: puede que se haya borrado o que el token ya no tenga acceso.';
		case 'TaskNotLinkedToIssueError':
			return 'Es una tarea local: no tiene issue en GitHub.';
		case 'BrowserOpenError':
			return `No se ha podido abrir el navegador: ${error.message}`;
		case 'StorageError':
			return `No se ha podido guardar en este equipo: ${error.message}`;
		default:
			return error.message;
	}
}
