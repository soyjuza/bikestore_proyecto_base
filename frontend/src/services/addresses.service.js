import { USE_MOCK } from '../config/env';
import { api, json } from './api';
import * as mock from './mock/db';

// Direcciones de envío guardadas en la cuenta (máximo 5)
export async function getAddresses() {
    if (USE_MOCK) return mock.listAddresses();
    return (await api('/addresses')).data;
}

export async function createAddress(data) {
    if (USE_MOCK) return mock.createAddress(data);
    return (await api('/addresses', { method: 'POST', body: json(data) })).data;
}

export async function updateAddress(id, data) {
    if (USE_MOCK) return mock.updateAddress(id, data);
    return (await api(`/addresses/${id}`, { method: 'PUT', body: json(data) })).data;
}

export async function deleteAddress(id) {
    if (USE_MOCK) return mock.deleteAddress(id);
    await api(`/addresses/${id}`, { method: 'DELETE' });
}
