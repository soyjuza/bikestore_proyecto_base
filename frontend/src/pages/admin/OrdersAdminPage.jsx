import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useToast } from '../../hooks/useToast';
import { EmptyState } from '../../components/ui';
import { CountUp, COLOR_ESTADO, EstadoChip } from '../../components/admin/Charts';
import { advanceOrder, getAllOrders } from '../../services/orders.service';
import { ESTADOS } from '../account/orderStatus';
import { avisarCambio } from './AdminLayout';
import { dateCO, money, plural } from '../../utils/format';

const SIGUIENTE_TEXTO = { 'En preparación': 'Empezar a preparar', Enviado: 'Marcar como enviado', Entregado: 'Marcar como entregado' };
const NOMBRE = { Pagado: 'Por preparar', 'En preparación': 'En preparación', Enviado: 'Enviados', Entregado: 'Entregados' };

const siguiente = (estado) => ESTADOS[ESTADOS.indexOf(estado) + 1] || null;

// Los cuatro pasos del envío en pequeño, para la tabla y el diálogo
function Pasos({ estado, grande = false }) {
    const k = ESTADOS.indexOf(estado);
    return (
        <ol className={`pasos${grande ? ' big' : ''}`} style={{ '--c': COLOR_ESTADO[estado] }} aria-label={`Envío: ${estado}`}>
            {ESTADOS.map((e, i) => (
                <li key={e} className={i < k ? 'done' : i === k ? 'on' : ''}>
                    <i />{grande && <span>{e === 'Pagado' ? 'Pagado' : e}</span>}
                </li>
            ))}
        </ol>
    );
}

// Pedidos de la tienda y estado del envío. Solo se avanza de a un paso.
export default function OrdersAdminPage() {
    const toast = useToast();
    const [params, setParams] = useSearchParams();
    const estado = ESTADOS.includes(params.get('estado')) ? params.get('estado') : 'todos';
    const [orders, setOrders] = useState([]);
    const [q, setQ] = useState('');
    const [abierto, setAbierto] = useState(null);
    const [guardando, setGuardando] = useState(false);
    const dialogRef = useRef(null);

    const load = useCallback(async () => {
        try {
            setOrders(await getAllOrders());
        } catch (err) {
            toast.show(err.message);
        }
    }, [toast]);

    useEffect(() => {
        load();
    }, [load]);

    useEffect(() => {
        const d = dialogRef.current;
        if (abierto && !d.open) d.showModal();
        if (!abierto && d.open) d.close();
    }, [abierto]);

    async function avanzar(o) {
        const destino = siguiente(o.estado);
        if (!destino) return;
        setGuardando(true);
        try {
            const nuevo = await advanceOrder(o.numero, destino);
            setOrders((lista) => lista.map((x) => (x.numero === o.numero ? { ...x, estado: nuevo.estado } : x)));
            setAbierto((a) => (a && a.numero === o.numero ? { ...a, estado: nuevo.estado } : a));
            avisarCambio();
            toast.show(`${o.numero} quedó en «${destino}»`);
        } catch (err) {
            toast.show(err.message);
            load();
        } finally {
            setGuardando(false);
        }
    }

    const filtrar = (e) => {
        if (e === 'todos') params.delete('estado');
        else params.set('estado', e);
        setParams(params, { replace: true });
    };

    const t = q.trim().toLowerCase();
    const lista = orders.filter((o) => (estado === 'todos' || o.estado === estado)
        && (!t || o.numero.toLowerCase().includes(t) || o.cliente.toLowerCase().includes(t) || o.email.toLowerCase().includes(t)));
    const cuenta = (e) => orders.filter((o) => o.estado === e).length;

    return (
        <>
            <div className="ahead">
                <div>
                    <h1>Pedidos</h1>
                    <p>Lleva cada pedido de «por preparar» a «entregado». Solo se puede avanzar, nunca devolver.</p>
                </div>
            </div>

            <div className="sumcards" role="group" aria-label="Filtrar por estado del envío">
                <button type="button" aria-pressed={estado === 'todos'} onClick={() => filtrar('todos')}>
                    <span>Todos</span><strong><CountUp value={orders.length} /></strong>
                </button>
                {ESTADOS.map((e) => (
                    <button key={e} type="button" aria-pressed={estado === e} onClick={() => filtrar(e)} style={{ '--c': COLOR_ESTADO[e] }}>
                        <span><i />{NOMBRE[e]}</span><strong><CountUp value={cuenta(e)} /></strong>
                    </button>
                ))}
            </div>

            <form className="atool" role="search" onSubmit={(e) => e.preventDefault()}>
                <label className="tf grow">
                    <span className="vh">Buscar pedido</span>
                    <input className="inp" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por número, cliente o correo" />
                </label>
                <p className="tcount" aria-live="polite">{lista.length} {plural(lista.length, 'pedido', 'pedidos')}</p>
            </form>

            {lista.length ? (
                <div className="box">
                    <table className="tbl tbl-click">
                        <thead><tr><th>Pedido</th><th>Cliente</th><th className="num">Total</th><th>Envío</th><th className="num">Siguiente paso</th></tr></thead>
                        <tbody>
                            {lista.map((o) => {
                                const destino = siguiente(o.estado);
                                const unidades = o.items.reduce((a, l) => a + l.cantidad, 0);
                                return (
                                    <tr key={o.numero}>
                                        <td className="first" data-l="Pedido">
                                            <button type="button" className="rowlink" onClick={() => setAbierto(o)}>
                                                <b>{o.numero}</b>
                                                <small>{dateCO(String(o.fecha).slice(0, 10))} · {unidades} {plural(unidades, 'producto', 'productos')}</small>
                                            </button>
                                        </td>
                                        <td data-l="Cliente"><div className="cli"><b>{o.cliente}</b><small>{o.ciudad}</small></div></td>
                                        <td className="num" data-l="Total">{money(o.total)}</td>
                                        <td data-l="Envío"><div className="envio"><Pasos estado={o.estado} /><EstadoChip estado={o.estado} /></div></td>
                                        <td data-l="Siguiente paso">
                                            <div className="acts">
                                                {destino
                                                    ? <button className="btn btn-outline btn-sm" disabled={guardando} onClick={() => avanzar(o)}>{SIGUIENTE_TEXTO[destino]}</button>
                                                    : <span className="meta">Terminado</span>}
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            ) : (
                <EmptyState title="Sin pedidos">No hay pedidos con ese estado o búsqueda.</EmptyState>
            )}

            <dialog ref={dialogRef} aria-labelledby="ped-t" onClose={() => setAbierto(null)}>
                {abierto && (
                    <div className="dlg ped">
                        <div className="ped-top">
                            <div>
                                <h2 id="ped-t">{abierto.numero}</h2>
                                <p className="meta">Pagado el {dateCO(String(abierto.fecha).slice(0, 10))}{abierto.ultimos4 && ` con la cuenta terminada en ${abierto.ultimos4}`}</p>
                            </div>
                            <EstadoChip estado={abierto.estado} />
                        </div>
                        <Pasos estado={abierto.estado} grande />
                        <div className="ped-dir">
                            <b>{abierto.cliente}</b>
                            <span>{abierto.email}{abierto.telefono && ` · ${abierto.telefono}`}</span>
                            <span>{abierto.direccion}, {abierto.ciudad}</span>
                        </div>
                        <ul className="ped-items">
                            {abierto.items.map((l) => (
                                <li key={l.id_producto}>
                                    <span>{l.cantidad} × {l.nombre}</span>
                                    <b>{money(l.precio * l.cantidad)}</b>
                                </li>
                            ))}
                            <li className="tot"><span>Total</span><b>{money(abierto.total)}</b></li>
                        </ul>
                        <div className="row">
                            <button type="button" className="btn btn-outline" onClick={() => setAbierto(null)}>Cerrar</button>
                            {siguiente(abierto.estado) && (
                                <button type="button" className="btn btn-primary" disabled={guardando} onClick={() => avanzar(abierto)}>
                                    {SIGUIENTE_TEXTO[siguiente(abierto.estado)]}
                                </button>
                            )}
                        </div>
                    </div>
                )}
            </dialog>
        </>
    );
}
