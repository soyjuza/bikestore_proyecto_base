import { USE_MOCK } from '../config/env';
import { api, json } from './api';
import * as mock from './mock/db';

// RF-09..12: crea el pedido con el carrito guardado, simula el pago y descuenta existencias
export async function createOrder(data) {
    if (USE_MOCK) return mock.createOrder(data);
    return (await api('/orders', { method: 'POST', body: json(data) })).data;
}

export async function getMyOrders() {
    if (USE_MOCK) return mock.listMyOrders();
    return (await api('/orders/mine')).data;
}

export async function getMyOrder(numero) {
    if (USE_MOCK) return mock.getMyOrder(numero);
    return (await api(`/orders/mine/${encodeURIComponent(numero)}`)).data;
}

// Cambia a dónde se envía el pedido. Solo se puede mientras siga en «Pagado».
export async function changeOrderAddress(numero, id_direccion) {
    if (USE_MOCK) return mock.changeOrderAddress(numero, id_direccion);
    return (await api(`/orders/mine/${encodeURIComponent(numero)}/direccion`, { method: 'PATCH', body: json({ id_direccion }) })).data;
}

// Panel del admin: todos los pedidos de la tienda, con filtro por estado y búsqueda
export async function getAllOrders(filters = {}) {
    if (USE_MOCK) return mock.listAllOrders(filters);
    const q = new URLSearchParams(filters).toString();
    return (await api(`/orders${q ? `?${q}` : ''}`)).data;
}

// Pasa el pedido al siguiente estado del envío (el backend no deja devolverlo ni saltar pasos)
export async function advanceOrder(numero, estado) {
    if (USE_MOCK) return mock.advanceOrder(numero, estado);
    return (await api(`/orders/${encodeURIComponent(numero)}/estado`, { method: 'PATCH', body: json({ estado }) })).data;
}
