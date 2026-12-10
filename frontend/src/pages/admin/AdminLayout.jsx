import { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useLogout } from '../../hooks/useLogout';
import { IconBox, IconDashboard, IconLogout, IconShop, IconTruck, IconUsers } from '../../components/Icons';
import { getProducts } from '../../services/products.service';
import { getAllOrders } from '../../services/orders.service';
import { initials } from '../../utils/format';

// Menú por grupos. Cada sección tiene atajos que abren su página ya filtrada (?estado= o ?grupo=).
const SECCIONES = [
    { titulo: 'General', to: '/admin', label: 'Tablero', Icon: IconDashboard },
    {
        titulo: 'Ventas', to: '/admin/pedidos', label: 'Pedidos', Icon: IconTruck, seccion: 'pedidos', param: 'estado',
        aviso: 'pedidos', avisoTitulo: 'Pedidos por preparar',
        sub: [['Pagado', 'Por preparar'], ['En preparación', 'En preparación'], ['Enviado', 'Enviados'], ['Entregado', 'Entregados']]
    },
    {
        titulo: 'Catálogo', to: '/admin/productos', label: 'Productos', Icon: IconBox, seccion: 'productos', param: 'grupo',
        aviso: 'productos', avisoTitulo: 'Productos agotados o con stock bajo',
        sub: [['bajo', 'Stock bajo'], ['agotados', 'Agotados'], ['inactivos', 'Inactivos']]
    },
    {
        titulo: 'Personas', to: '/admin/usuarios', label: 'Usuarios', Icon: IconUsers, seccion: 'usuarios', param: 'grupo',
        sub: [['cliente', 'Clientes'], ['admin', 'Administradores'], ['off', 'Desactivadas']]
    }
];

const TITULOS = { '': 'Tablero', pedidos: 'Pedidos', productos: 'Productos', usuarios: 'Usuarios' };

// Las páginas del panel avisan con este evento cuando cambian algo, para recalcular los numeritos del menú
export function avisarCambio() {
    window.dispatchEvent(new Event('bikestore:admin'));
}

// Panel del administrador (RF-17 a RF-31). La ruta está protegida con ProtectedRoute roles={['admin']}.
export default function AdminLayout() {
    const { user } = useAuth();
    const logout = useLogout();
    const { pathname } = useLocation();
    const [params] = useSearchParams();
    const seccion = pathname.split('/')[2] || '';
    const [avisos, setAvisos] = useState({ pedidos: 0, productos: 0 });
    const [conteo, setConteo] = useState({});
    const [abiertas, setAbiertas] = useState(() => new Set([seccion]));

    // la sección en la que estás siempre queda abierta
    useEffect(() => {
        setAbiertas((a) => (a.has(seccion) ? a : new Set(a).add(seccion)));
    }, [seccion]);

    const alternar = (sec) => setAbiertas((a) => {
        const nueva = new Set(a);
        if (nueva.has(sec)) nueva.delete(sec);
        else nueva.add(sec);
        return nueva;
    });

    const contar = useCallback(async () => {
        try {
            const [pedidos, productos] = await Promise.all([getAllOrders(), getProducts({ incluirInactivos: true })]);
            const porEstado = (e) => pedidos.filter((o) => o.estado === e).length;
            setAvisos({ pedidos: porEstado('Pagado'), productos: productos.filter((p) => p.activo && p.stock <= 3).length });
            setConteo({
                pedidos: { Pagado: porEstado('Pagado'), 'En preparación': porEstado('En preparación'), Enviado: porEstado('Enviado'), Entregado: porEstado('Entregado') },
                productos: {
                    bajo: productos.filter((p) => p.activo && p.stock > 0 && p.stock <= 3).length,
                    agotados: productos.filter((p) => p.activo && p.stock <= 0).length,
                    inactivos: productos.filter((p) => !p.activo).length
                }
            });
        } catch {
            // si falla, el menú queda sin numeritos
        }
    }, []);

    useEffect(() => {
        contar();
        window.addEventListener('bikestore:admin', contar);
        return () => window.removeEventListener('bikestore:admin', contar);
    }, [contar]);

    useEffect(() => {
        document.title = `${TITULOS[seccion] || 'Panel'} · Panel admin | BikeStore`;
    }, [seccion]);

    const hoy = new Date().toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' });

    return (
        <div className="admin">
            <nav className="aside" aria-label="Panel de administración">
                <Link className="alogo" to="/admin" aria-label="BikeStore, panel de administración">
                    <img src="/img/marca/isotipo-claro.png" alt="" />
                    <span>BikeStore<small>Panel admin</small></span>
                </Link>
                <div className="alinks">
                    {SECCIONES.map((sec) => {
                        const abierta = sec.sub && abiertas.has(sec.seccion);
                        const filtro = seccion === sec.seccion ? params.get(sec.param) : null;
                        return (
                            <div className="agroup" key={sec.to}>
                                <p className="atitle">{sec.titulo}</p>
                                <div className="arow">
                                    <NavLink to={sec.to} end aria-current={pathname === sec.to && !filtro ? 'page' : undefined}>
                                        <sec.Icon /><span>{sec.label}</span>
                                        {sec.aviso && avisos[sec.aviso] > 0 && <em className="abadge" title={sec.avisoTitulo}>{avisos[sec.aviso]}</em>}
                                    </NavLink>
                                    {sec.sub && (
                                        <button type="button" className={`atoggle${abierta ? ' open' : ''}`} onClick={() => alternar(sec.seccion)}
                                            aria-expanded={abierta} aria-controls={`asub-${sec.seccion}`} aria-label={`${abierta ? 'Ocultar' : 'Mostrar'} los atajos de ${sec.label}`}>
                                            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
                                        </button>
                                    )}
                                </div>
                                {abierta && (
                                    <ul className="asub" id={`asub-${sec.seccion}`}>
                                        {sec.sub.map(([valor, nombre]) => {
                                            const n = conteo[sec.seccion]?.[valor];
                                            return (
                                                <li key={valor}>
                                                    <Link to={`${sec.to}?${sec.param}=${encodeURIComponent(valor)}`} aria-current={filtro === valor ? 'page' : undefined}>
                                                        <span>{nombre}</span>{n > 0 && <small>{n}</small>}
                                                    </Link>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                )}
                            </div>
                        );
                    })}
                </div>
                <div className="abot">
                    <div className="awho">
                        <span className="avatar">{initials(user?.nombre || '')}</span>
                        <div><b>{user?.nombre}</b><small>{user?.email}</small></div>
                    </div>
                    <Link to="/"><IconShop /><span>Ver la tienda</span></Link>
                    <button type="button" onClick={logout}><IconLogout /><span>Cerrar sesión</span></button>
                </div>
            </nav>
            <section className="amain">
                <div className="abar">
                    <p><span>Panel admin</span> / <b>{TITULOS[seccion] || 'Panel'}</b></p>
                    <p className="afecha">{hoy}</p>
                </div>
                <Outlet />
            </section>
        </div>
    );
}
