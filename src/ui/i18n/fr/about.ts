import type { Translation } from '../catalog';
import type { about as es } from '../es/about';

/** «About» dialog. */
export const about: Translation<typeof es> = {
	title: 'À propos de Nexus',
	tagline: 'Planificateur quotidien et chronomètre pour votre travail sur GitHub.',
	open: 'À propos de Nexus',
	openTip: 'Version installée, nouveautés et informations pour signaler un problème',
	close: 'Fermer',
	closeTip: 'Fermer (Esc)',
	version: 'Version {version}',
	development: 'développement',
	commitTip: 'Voir sur GitHub le commit {commit} utilisé pour la compilation',
	news: 'Nouveautés de cette version',
	newsDate: 'publiée le {date}',
	noNews: 'Le journal des modifications ne mentionne pas cette version.',
	previous: 'Versions précédentes',
	previousTip: 'Voir aussi ce qu’ont apporté les versions précédentes',
	kind: {
		feat: 'Nouveautés',
		fix: 'Corrections',
		perf: 'Performances',
		refactor: 'Changements internes',
		other: 'Autres'
	},
	dependencies: (n: number) => (n < 2 ? `${n} dépendance mise à jour` : `${n} dépendances mises à jour`),
	author: 'Créé par',
	authorTip: 'Ouvrir {url} dans le navigateur',
	license: 'Logiciel libre sous licence {license}, sans garantie',
	licenseTip: 'Lire la licence sur GitHub : vous pouvez l’utiliser, le modifier et le partager, avec son code ouvert',
	details: {
		title: 'Informations techniques',
		system: 'Système',
		package: 'Paquet',
		commit: 'Commit',
		webview: 'WebView',
		tauri: 'Tauri',
		sqlite: 'SQLite',
		dataFolder: 'Vos données'
	},
	copy: 'Copier les infos',
	copyTip: 'Copier la version et les informations techniques, à coller dans un rapport',
	copied: 'Informations copiées',
	copyFailed: 'Impossible de copier dans le presse-papiers',
	repository: 'Code',
	repositoryTip: 'Ouvrir le dépôt sur GitHub',
	report: 'Signaler un problème',
	reportTip: 'Ouvrir une nouvelle issue sur GitHub avec la version et le système déjà remplis',
	check: 'Rechercher des mises à jour',
	checkTip: 'Demander à GitHub s’il existe une nouvelle version',
	checking: 'Recherche…',
	upToDate: 'Vous avez la dernière version.',
	checkFailed: 'Vérification impossible : {error}',
	available: 'Voir la version {version}',
	availableTip: 'Voir ce qu’apporte la nouvelle version et l’installer'
};
