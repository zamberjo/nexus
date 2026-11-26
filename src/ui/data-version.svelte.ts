/**
 * Sube cada vez que cambian datos que otras pantallas muestran (una
 * sincronización, una acción de la paleta, el cronómetro). Las vistas leen
 * `dataVersion.value` en un `$effect` y vuelven a cargar.
 */
export const dataVersion = $state({ value: 0 });

export function notifyDataChanged(): void {
	dataVersion.value++;
}
