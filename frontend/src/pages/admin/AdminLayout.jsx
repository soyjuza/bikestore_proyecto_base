import { Link, NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { IconBox, IconDashboard, IconShop, IconUsers } from '../../components/Icons';
import { initials } from '../../utils/format';

const LINKS = [
    ['/admin', 'Tablero', IconDashboard],
    ['/admin/productos', 'Productos', IconBox],
    ['/admin/usuarios', 'Usuarios', IconUsers]
];

// Panel del administrador (RF-17 a RF-31). La ruta está protegida con ProtectedRoute roles={['admin']}.
export default function AdminLayout() {
    const { user } = useAuth();
    return (
        <div className="view">
            <div className="admin">
                <nav className="aside" aria-label="Panel de administración">
                    <p className="atit">Administración<small>BikeStore</small></p>
                    {LINKS.map(([to, label, Icon]) => (
                        <NavLink key={to} to={to} end>
                            <Icon /><span>{label}</span>
                        </NavLink>
                    ))}
                    <div className="abot">
                        <div className="awho">
                            <span className="avatar">{initials(user?.nombre || '')}</span>
                            <div><b>{user?.nombre}</b><small>Administrador</small></div>
                        </div>
                        <Link to="/"><IconShop /><span>Ver la tienda</span></Link>
                    </div>
                </nav>
                <section className="amain">
                    <Outlet />
                </section>
            </div>
        </div>
    );
}
