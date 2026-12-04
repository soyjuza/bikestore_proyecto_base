export const API_URL =
    import.meta.env.VITE_API_URL || 'http://localhost:3000/api';

export const SERVER_URL = API_URL.replace(/\/api\/?$/, '');

// Modo demo: con VITE_USE_MOCK=true los servicios usan datos de demostración guardados en localStorage.
// Si la variable no está, se usa el backend real: así un despliegue nunca queda con datos falsos sin que se note.
export const USE_MOCK = import.meta.env.VITE_USE_MOCK === 'true';
