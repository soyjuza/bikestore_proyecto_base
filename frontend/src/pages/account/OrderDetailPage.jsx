import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useCart } from '../../hooks/useCart';
import { EmptyState, Message, ProductImage } from '../../components/ui';
import { changeOrderAddress, getMyOrder } from '../../services/orders.service';
import { getAddresses } from '../../services/addresses.service';
import { ESTADOS, orderStep } from './orderStatus';
import { dateCO, money } from '../../utils/format';

export default function OrderDetailPage() {
    const { numero } = useParams();
    const { products } = useCart();
    const [order, setOrder] = useState(undefined);
    // cambio de dirección: null = cerrado, [] o lista = abierto con las direcciones guardadas
    const [addresses, setAddresses] = useState(null);
    const [addressId, setAddressId] = useState(null);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [done, setDone] = useState('');

    useEffect(() => {
        let alive = true;
        getMyOrder(numero).then((o) => alive && setOrder(o), () => alive && setOrder(null));
        return () => {
            alive = false;
        };
    }, [numero]);

    if (order === undefined) return null;

    if (!order) {
        return (
            <EmptyState title="Pedido no encontrado" action={<Link className="btn btn-primary" to="/cuenta">Volver a mis pedidos</Link>}>
                Ese número no corresponde a ninguno de tus pedidos.
            </EmptyState>
        );
    }

    const k = orderStep(order);
    const editable = order.estado === 'Pagado';

    function openChange() {
        setError('');
        setDone('');
        getAddresses().then((list) => {
            setAddresses(list);
            setAddressId(list[0]?.id_direccion ?? null);
        }, (e) => setError(e.message));
    }

    async function saveChange() {
        if (!addressId) return;
        setSaving(true);
        setError('');
        try {
            setOrder(await changeOrderAddress(order.numero, addressId));
            setAddresses(null);
            setDone('Listo, tu pedido se enviará a la dirección nueva.');
        } catch (e) {
            setError(e.message);
            // si la tienda ya lo empezó a preparar, se recarga para mostrar el estado real
            if (e.status === 409) {
                setAddresses(null);
                getMyOrder(order.numero).then(setOrder, () => {});
            }
        } finally {
            setSaving(false);
        }
    }

    return (
        <>
            <Link className="linkbtn" to="/cuenta" style={{ marginBottom: 10 }}>Volver a mis pedidos</Link>
            <div className="acc-top">
                <h2 className="acc-h">Pedido {order.numero}</h2>
                <p className="meta">Pagado el {dateCO(order.fecha)}</p>
            </div>
            <ol className="track">
                {ESTADOS.map((e, i) => (
                    <li key={e} className={i < k ? 'done' : i === k ? 'on' : ''} aria-current={i === k ? 'step' : undefined}>
                        <i /><span>{e}</span>
                    </li>
                ))}
            </ol>
            <div className="clines" style={{ marginTop: 28 }}>
                {order.items.map((l) => {
                    const p = products.find((x) => x.id_producto === l.id_producto);
                    return (
                        <article className="crow oline" key={l.id_producto}>
                            {p
                                ? <Link className="media" to={`/producto/${p.id_producto}`} aria-label={`Ver ${l.nombre}`}><ProductImage product={p} decorative /></Link>
                                : <span className="media" />}
                            <div>
                                <h3>{p ? <Link to={`/producto/${p.id_producto}`}>{l.nombre}</Link> : l.nombre}</h3>
                                <p className="meta">{l.cantidad} × {money(l.precio)}</p>
                            </div>
                            <div className="lp"><strong>{money(l.precio * l.cantidad)}</strong></div>
                        </article>
                    );
                })}
            </div>
            <div className="odet">
                <div>
                    <p className="optlabel">Envío a</p>
                    <p className="meta">{order.direccion}, {order.ciudad}</p>
                    {editable && addresses === null && (
                        <button type="button" className="linkbtn" onClick={openChange}>Cambiar dirección</button>
                    )}
                </div>
                <div><p className="optlabel">Pago</p><p className="meta">{order.ultimos4 ? `Cuenta terminada en ${order.ultimos4}` : 'Pago simulado'}</p></div>
                <div className="kv tot"><span>Total pagado</span><strong>{money(order.total)}</strong></div>
            </div>
            <Message kind="ok">{done}</Message>
            <Message kind="err">{error}</Message>
            {addresses !== null && (
                <div className="dirnew" style={{ marginTop: 20 }}>
                    <h3>¿A dónde enviamos tu pedido?</h3>
                    <p className="hint">Puedes cambiarla hasta que empecemos a preparar tu pedido.</p>
                    {addresses.length > 0 ? (
                        <div className="dirs" role="radiogroup" aria-label="Elija a dónde enviar el pedido">
                            {addresses.map((d) => (
                                <label className="dir" key={d.id_direccion}>
                                    <input type="radio" name="id_direccion" value={d.id_direccion}
                                        checked={addressId === d.id_direccion}
                                        onChange={() => setAddressId(d.id_direccion)} />
                                    <div>
                                        <b>{d.linea}</b>
                                        <small>{d.ciudad}</small>
                                        <small>Celular {d.telefono}</small>
                                    </div>
                                </label>
                            ))}
                        </div>
                    ) : (
                        <p className="meta">No tienes direcciones guardadas. Agrégala en <Link to="/cuenta/direcciones">Mis direcciones</Link> y vuelve aquí.</p>
                    )}
                    <div style={{ display: 'flex', gap: 16, alignItems: 'center', marginTop: 14 }}>
                        {addresses.length > 0 && (
                            <button type="button" className="btn btn-primary" onClick={saveChange} disabled={saving}>
                                {saving ? 'Guardando' : 'Enviar a esta dirección'}
                            </button>
                        )}
                        <button type="button" className="linkbtn" onClick={() => { setAddresses(null); setError(''); }}>Cancelar</button>
                    </div>
                </div>
            )}
            {!editable && <p className="meta" style={{ marginTop: 14 }}>La dirección ya no se puede cambiar porque tu pedido está {order.estado.toLowerCase()}.</p>}
        </>
    );
}
