// Reglas de la dirección de envío. Son las mismas que revisa el backend (addresses.service.js).
import UBICACIONES from '../data/ubicaciones.json';

export { UBICACIONES };
export const MAX_DIRECCIONES = 5;
export const TIPOS_VIA = ['Calle', 'Carrera', 'Avenida', 'Avenida Calle', 'Avenida Carrera', 'Diagonal', 'Transversal', 'Circular'];

export const EMPTY_DIRECCION = {
    id_departamento: '', id_municipio: '', barrio: '', tipo_via: 'Calle', numero_via: '', numero_cruce: '', numero_placa: '',
    complemento: '', descripcion: '', telefono: ''
};

const NUMERO_VIA = /^\d{1,3}\s?[A-Z]?(\s?BIS)?(\s?[A-Z])?(\s(SUR|ESTE))?$/i;
const PLACA = /^\d{1,3}[A-Z]?$/i;

export function departamento(id) {
    return UBICACIONES.find((d) => d.id === id) || null;
}

export function municipio(id) {
    const d = departamento(String(id).slice(0, 2));
    const m = d?.municipios.find((x) => x.id === id);
    return m ? { ...m, departamento: d.nombre, id_departamento: d.id } : null;
}

// Calle 30 # 28-14, Apto 201, barrio Zamorano (casa de reja negra)
export function lineaDireccion(d) {
    let linea = `${d.tipo_via} ${d.numero_via} # ${d.numero_cruce}-${d.numero_placa}`;
    if (d.complemento) linea += `, ${d.complemento}`;
    linea += `, barrio ${d.barrio}`;
    if (d.descripcion) linea += ` (${d.descripcion})`;
    return linea;
}

export function ciudadDireccion(d) {
    return d.municipio === d.departamento ? d.municipio : `${d.municipio}, ${d.departamento}`;
}

// Devuelve [mensaje, campos con error] o null si está bien
export function validarDireccion(d) {
    const obligatorios = ['id_departamento', 'id_municipio', 'barrio', 'numero_via', 'numero_cruce', 'numero_placa', 'telefono'];
    const vacios = obligatorios.filter((k) => !String(d[k] || '').trim());
    if (vacios.length) return ['Faltan datos de la dirección. Complete los campos marcados.', vacios];
    const malos = ['numero_via', 'numero_cruce'].filter((k) => !NUMERO_VIA.test(d[k].trim().replace(/\s+/g, ' ')));
    if (!PLACA.test(d.numero_placa.trim())) malos.push('numero_placa');
    if (malos.length) return ['Revise los números de la dirección, por ejemplo Calle 30 # 28-14.', malos];
    if (d.barrio.trim().length < 2 || d.barrio.trim().length > 60) return ['Escriba el nombre del barrio (máximo 60 letras).', ['barrio']];
    if (d.complemento.trim().length > 40) return ['El complemento es demasiado largo (máximo 40 letras).', ['complemento']];
    if (d.descripcion.trim().length > 100) return ['La descripción de la vivienda es demasiado larga (máximo 100 letras).', ['descripcion']];
    if (!/^3\d{9}$/.test(d.telefono.replace(/[\s-]/g, ''))) return ['Escriba un celular de 10 dígitos que empiece por 3, por ejemplo 3001234567.', ['telefono']];
    return null;
}

// lo que se manda a la API (sin el departamento: sale del municipio)
export function datosDireccion(d) {
    const { id_departamento, ...resto } = d;
    return Object.fromEntries(Object.entries(resto).map(([k, v]) => [k, String(v).trim()]));
}

// de una dirección guardada al formulario para editarla
export function formularioDireccion(d) {
    return Object.fromEntries(Object.keys(EMPTY_DIRECCION).map((k) => [k, d[k] ?? '']));
}
