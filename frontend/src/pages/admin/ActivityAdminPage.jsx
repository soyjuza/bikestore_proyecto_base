import { useEffect, useState } from 'react';
import { EmptyState } from '../../components/ui';
import { getActividad } from '../../services/actividad.service';
import { dateCO, initials } from '../../utils/format';
import { useToast } from '../../hooks/useToast';

// Cómo se lee cada código que guarda el backend. tipo: color de la etiqueta (.st)
const ACCIONES = {
    sesion_iniciada: ['Inició sesión', ''],
    sesion_fallida: ['Intento fallido de inicio de sesión', 'out'],
    sesion_rechazada: ['Intentó entrar con la cuenta desactivada', 'out'],
    cuenta_creada: ['Creó su cuenta', 'on'],
    admin_inicial: ['Creó el primer administrador', 'on'],
    recuperacion_pedida: ['Pidió recuperar la contraseña', 'low'],
    contrasena_cambiada: ['Cambió su contraseña', 'low'],
    perfil_editado: ['Editó sus datos', ''],
    pedido_pagado: ['Pagó un pedido', 'on'],
    pago_rechazado: ['Pago rechazado', 'out'],
    pedido_direccion: ['Cambió la dirección del pedido', ''],
    pedido_estado: ['Cambió el estado del pedido', ''],
    producto_creado: ['Creó un producto', 'on'],
    producto_editado: ['Editó un producto', ''],
    producto_activado: ['Activó un producto', 'on'],
    producto_inactivado: ['Inactivó un producto', 'off'],
    fotos_agregadas: ['Agregó fotos', ''],
    foto_borrada: ['Borró una foto', 'off'],
    foto_principal: ['Cambió la foto principal', ''],
    fotos_ordenadas: ['Ordenó las fotos', ''],
    usuario_rol: ['Cambió el rol de una cuenta', 'low'],
    usuario_activado: ['Activó una cuenta', 'on'],
    usuario_desactivado: ['Desactivó una cuenta', 'off']
};

const PESTANAS = [
    ['todos', 'Todo'],
    ['admin', 'Administradores'],
    ['cliente', 'Clientes'],
    ['fallidos', 'Intentos fallidos']
];

// 2026-12-11 14:05:33 → 11/12/2026 y 2:05 p. m.
function hora(fecha) {
    const [h, m] = String(fecha).slice(11, 16).split(':').map(Number);
    return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'a. m.' : 'p. m.'}`;
}

// Registro de lo que hacen los admins en el panel y los clientes en la tienda. Nunca muestra la IP: no se guarda.
export default function ActivityAdminPage() {
    const toast = useToast();
    const [quien, setQuien] = useState('todos');
    const [q, setQ] = useState('');
    const [busqueda, setBusqueda] = useState('');
    const [pagina, setPagina] = useState(1);
    const [data, setData] = useState(null);

    // se busca cuando la persona deja de escribir (300 ms), no con cada letra
    useEffect(() => {
        const t = setTimeout(() => {
            setBusqueda(q);
            setPagina(1);
        }, 300);
        return () => clearTimeout(t);
    }, [q]);

    useEffect(() => {
        let vigente = true;
        getActividad({ quien, q: busqueda, pagina })
            .then((d) => vigente && setData(d))
            .catch((err) => toast.show(err.message));
        return () => {
            vigente = false;
        };
    }, [quien, busqueda, pagina, toast]);

    const cambiarPestana = (k) => {
        setQuien(k);
        setPagina(1);
    };

    const items = data?.items || [];

    return (
        <>
            <div className="ahead">
                <div>
                    <h1>Actividad</h1>
                    <p>Lo que hacen los administradores en el panel y los clientes en la tienda. No se guarda la IP de nadie.</p>
                </div>
            </div>

            <div className="atool actool">
                <div className="seg" role="group" aria-label="Qué actividad ver">
                    {PESTANAS.map(([k, nombre]) => (
                        <button key={k} type="button" aria-pressed={quien === k} onClick={() => cambiarPestana(k)}>{nombre}</button>
                    ))}
                </div>
                <label className="tf grow">
                    <span className="vh">Buscar en la actividad</span>
                    <input className="inp" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por persona, pedido o producto, ej.: BS-2026, casco" />
                </label>
                <p className="tcount" aria-live="polite">{data ? `${data.total} ${data.total === 1 ? 'registro' : 'registros'}` : ''}</p>
            </div>

            {data && !items.length ? (
                <EmptyState title="Sin registros">{busqueda || quien !== 'todos' ? 'No hay actividad que coincida con el filtro.' : 'Todavía no hay actividad guardada.'}</EmptyState>
            ) : (
                <div className="box">
                    <table className="tbl actbl">
                        <thead><tr><th>Cuándo</th><th>Quién</th><th>Qué hizo</th><th>Detalle</th></tr></thead>
                        <tbody>
                            {items.map((a) => {
                                const [texto, tipo] = ACCIONES[a.accion] || [a.accion, ''];
                                return (
                                    <tr key={a.id_actividad}>
                                        <td className="first" data-l="Cuándo"><b className="acfecha">{dateCO(a.fecha)}</b><small className="achora">{hora(a.fecha)}</small></td>
                                        <td data-l="Quién">
                                            {a.nombre ? (
                                                <div className="who">
                                                    <span className="avatar">{initials(a.nombre)}</span>
                                                    <div><b>{a.nombre}</b><small>{a.rol === 'admin' ? 'Administrador' : 'Cliente'} · {a.email}</small></div>
                                                </div>
                                            ) : (
                                                <span className="acanon">Sin cuenta</span>
                                            )}
                                        </td>
                                        <td data-l="Qué hizo"><span className={`st ${tipo}`}>{texto}</span></td>
                                        <td data-l="Detalle" className="acdet">
                                            {a.referencia && <b>{a.referencia}</b>}
                                            {a.detalle && <span>{a.detalle}</span>}
                                            {!a.referencia && !a.detalle && <span className="acvacio">—</span>}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}

            {data && data.paginas > 1 && (
                <nav className="acpag" aria-label="Páginas de la actividad">
                    <button type="button" className="btn btn-sm btn-outline" disabled={pagina <= 1} onClick={() => setPagina(pagina - 1)}>Más recientes</button>
                    <span>Página {data.pagina} de {data.paginas}</span>
                    <button type="button" className="btn btn-sm btn-outline" disabled={pagina >= data.paginas} onClick={() => setPagina(pagina + 1)}>Más antiguos</button>
                </nav>
            )}
        </>
    );
}
