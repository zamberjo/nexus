import type { AppError, UpdateInstallError } from '#core/shared/errors';
import { formatTime } from './format';
import { t } from './i18n';

/** User-facing message for any typed error from the core. */
export function errorMessage(error: AppError): string {
	switch (error.kind) {
		case 'ValidationError':
			return t('shell.errors.validation', { detail: error.message });
		case 'GitHubAuthError':
			return t('shell.errors.githubAuth');
		case 'GitHubNotConnectedError':
			return t('shell.errors.githubNotConnected');
		case 'GitHubRateLimitError': {
			const resetsAt = (error as AppError & { resetsAtEpochMs: number }).resetsAtEpochMs;
			return t('shell.errors.githubRateLimit', { time: formatTime(resetsAt) });
		}
		case 'NetworkError':
			return t('shell.errors.network');
		case 'GitHubApiError':
			if (/not accessible by (personal access|integration)/i.test(error.message)) {
				return t('shell.errors.githubForbidden');
			}
			if (/empty or invalid response|^HTTP 50[234]\b/i.test(error.message)) {
				return t('shell.errors.githubUnavailable');
			}
			return t('shell.errors.githubUnexpected', { detail: error.message });
		case 'ProjectAlreadyConfiguredError':
			return t('shell.errors.projectAlreadyConfigured');
		case 'NotFoundError':
			return t('shell.errors.notFound');
		case 'TaskNotLinkedToIssueError':
			return t('shell.errors.taskNotLinked');
		case 'BrowserOpenError':
			return t('shell.errors.browserOpen', { detail: error.message });
		case 'UpdateInstallError':
			return (error as UpdateInstallError).reason === 'rejected' ? t('shell.errors.updateRejected') : t('shell.errors.updateFailed', { detail: error.message });
		case 'StorageError':
			return t('shell.errors.storage', { detail: error.message });
		default:
			return error.message;
	}
}
