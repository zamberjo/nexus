import type { Translation } from '../catalog';
import type { about as es } from '../es/about';

/** «About» dialog. */
export const about: Translation<typeof es> = {
	title: 'Acerca do Nexus',
	tagline: 'Planeador diário e cronómetro para o seu trabalho no GitHub.',
	open: 'Acerca do Nexus',
	openTip: 'Versão instalada, novidades e dados para comunicar um problema',
	close: 'Fechar',
	closeTip: 'Fechar (Esc)',
	version: 'Versão {version}',
	development: 'desenvolvimento',
	commitTip: 'Ver no GitHub o commit {commit} com que foi compilado',
	news: 'O que inclui',
	newsDate: 'publicada em {date}',
	noNews: 'O registo de alterações não inclui esta versão.',
	previous: 'Versões anteriores',
	previousTip: 'Ver também o que trouxeram as versões anteriores',
	kind: {
		feat: 'Novidades',
		fix: 'Correções',
		perf: 'Desempenho',
		refactor: 'Alterações internas',
		other: 'Outros'
	},
	dependencies: (n: number) => (n === 1 ? '1 dependência atualizada' : `${n} dependências atualizadas`),
	author: 'Criado por',
	authorTip: 'Abrir {url} no navegador',
	license: 'Software livre com licença {license}, sem garantia',
	licenseTip: 'Ler a licença no GitHub: pode usá-lo, alterá-lo e partilhá-lo, com o código aberto',
	details: {
		title: 'Dados técnicos',
		system: 'Sistema',
		package: 'Pacote',
		commit: 'Commit',
		webview: 'WebView',
		tauri: 'Tauri',
		sqlite: 'SQLite',
		dataFolder: 'Os seus dados'
	},
	copy: 'Copiar dados',
	copyTip: 'Copiar a versão e os dados técnicos, para os colar num relatório',
	copied: 'Dados copiados',
	copyFailed: 'Não foi possível copiar para a área de transferência',
	repository: 'Código',
	repositoryTip: 'Abrir o repositório no GitHub',
	report: 'Comunicar um problema',
	reportTip: 'Abrir uma issue nova no GitHub com a versão e o sistema já preenchidos',
	check: 'Procurar atualizações',
	checkTip: 'Perguntar ao GitHub se há uma versão nova',
	checking: 'A procurar…',
	upToDate: 'Tem a versão mais recente.',
	checkFailed: 'Não foi possível verificar: {error}',
	available: 'Ver a versão {version}',
	availableTip: 'Ver o que traz a versão nova e instalá-la'
};
