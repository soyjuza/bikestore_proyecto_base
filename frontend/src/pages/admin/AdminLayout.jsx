import { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useLogout } from '../../hooks/useLogout';
import { IconActivity, IconBox, IconDashboard, IconLogout, IconShop, IconTruck, IconUsers } from '../../components/Icons';
import { getProducts } from '../../services/products.service';
import { getAllOrders } from '../../services/orders.service';
import { initials } from '../../utils/format';

const LINKS = [
    ['/admin', 'Tablero', IconDashboard, null],
    ['/admin/pedidos', 'Pedidos', IconTruck, 'pedidos'],
    ['/admin/productos', 'Productos', IconBox, 'productos'],
    ['/admin/usuarios', 'Usuarios', IconUsers, null],
    ['/admin/actividad', 'Actividad', IconActivity, null]
];

const TITULOS = { '': 'Tablero', pedidos: 'Pedidos', productos: 'Productos', usuarios: 'Usuarios', actividad: 'Actividad' };

// Las páginas del panel avisan con este evento cuando cambian algo, para recalcular los numeritos del menú
export function avisarCambio() {
    window.dispatchEvent(new Event('bikestore:admin'));
}

// Panel del administrador (RF-17 a RF-31). La ruta está protegida con ProtectedRoute roles={['admin']}.
export default function AdminLayout() {
    const { user } = useAuth();
    const logout = useLogout();
    const { pathname } = useLocation();
    const seccion = pathname.split('/')[2] || '';
    const [avisos, setAvisos] = useState({ pedidos: 0, productos: 0 });

    const contar = useCallback(async () => {
        try {
            const [pedidos, productos] = await Promise.all([getAllOrders({ estado: 'Pagado' }), getProducts({ incluirInactivos: true })]);
            setAvisos({ pedidos: pedidos.length, productos: productos.filter((p) => p.activo && p.stock <= 3).length });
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
                    {LINKS.map(([to, label, Icon, aviso]) => (
                        <NavLink key={to} to={to} end={to === '/admin'}>
                            <Icon /><span>{label}</span>
                            {aviso && avisos[aviso] > 0 && (
                                <em className="abadge" title={aviso === 'pedidos' ? 'Pedidos por preparar' : 'Productos agotados o con stock bajo'}>
                                    {avisos[aviso]}
                                </em>
                            )}
                        </NavLink>
                    ))}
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
