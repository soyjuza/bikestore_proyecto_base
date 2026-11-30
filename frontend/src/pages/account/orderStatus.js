// Estado del envío del pedido. Lo cambia el administrador desde Panel admin > Pedidos,
// solo hacia adelante: Pagado -> En preparación -> Enviado -> Entregado.
export const ESTADOS = ['Pagado', 'En preparación', 'Enviado', 'Entregado'];

export function orderStep(order) {
    const k = ESTADOS.indexOf(order?.estado);
    return k < 0 ? 0 : k;
}
