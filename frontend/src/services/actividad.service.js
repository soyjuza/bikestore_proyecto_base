import { USE_MOCK } from '../config/env';
import { api } from './api';

// Registro de actividad del panel admin. ?quien=todos|admin|cliente|fallidos&q=texto&pagina=1
export async function getActividad({ quien = 'todos', q = '', pagina = 1 } = {}) {
    // en el modo demo no hay backend que registre acciones
    if (USE_MOCK) return { items: [], total: 0, pagina: 1, paginas: 1 };
    const params = new URLSearchParams({ quien, pagina: String(pagina) });
    if (q.trim()) params.set('q', q.trim());
    return (await api(`/actividad?${params}`)).data;
}
