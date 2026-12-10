import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { EmptyState } from '../../components/ui';
import { getUsers, setUserActive, updateUserRole } from '../../services/users.service';
import { dateCO, initials } from '../../utils/format';
import { CountUp } from '../../components/admin/Charts';

const GRUPOS = {
    todos: { nombre: 'Todos', test: () => true },
    admin: { nombre: 'Administradores', color: 'var(--ink)', test: (u) => u.rol === 'admin' },
    cliente: { nombre: 'Clientes', color: 'var(--blue)', test: (u) => u.rol === 'cliente' },
    off: { nombre: 'Desactivadas', color: 'var(--muted2)', test: (u) => !u.activo }
};

// color del avatar según el nombre: siempre el mismo para la misma persona
function tono(nombre) {
    let h = 0;
    for (const ch of nombre) h = (h * 31 + ch.charCodeAt(0)) % 360;
    return h;
}

// RF-27..31: consultar cuentas, asignar roles y activar o desactivar el acceso
export default function UsersAdminPage() {
    const { user: me } = useAuth();
    const toast = useToast();
    const [users, setUsers] = useState([]);
    const [filters, setFilters] = useState({ q: '' });
    const [params, setParams] = useSearchParams();
    // el grupo va en la dirección (/admin/usuarios?grupo=cliente) para que el menú de la izquierda lleve directo
    const grupo = GRUPOS[params.get('grupo')] ? params.get('grupo') : 'todos';
    const verGrupo = (k) => {
        if (k === 'todos') params.delete('grupo');
        else params.set('grupo', k);
        setParams(params, { replace: true });
    };

    const load = useCallback(async () => {
        try {
            setUsers(await getUsers());
        } catch (err) {
            toast.show(err.message);
        }
    }, [toast]);

    useEffect(() => {
        load();
    }, [load]);

    async function changeRole(u, rol) {
        try {
            await updateUserRole(u.id_usuario, rol);
            await load();
            toast.show(`Rol actualizado: ${u.nombre} ahora es ${rol === 'admin' ? 'administrador' : 'cliente'}`);
        } catch (err) {
            toast.show(err.message);
        }
    }

    async function toggle(u) {
        try {
            await setUserActive(u.id_usuario, !u.activo);
            await load();
            toast.show(!u.activo ? `La cuenta de ${u.nombre} quedó activa` : `La cuenta de ${u.nombre} quedó desactivada: ya no puede iniciar sesión`);
        } catch (err) {
            toast.show(err.message);
        }
    }

    const q = filters.q.trim().toLowerCase();
    const list = users.filter((u) => (!q || u.nombre.toLowerCase().includes(q) || u.email.toLowerCase().includes(q))
        && GRUPOS[grupo].test(u));

    const setF = (e) => setFilters({ ...filters, [e.target.name]: e.target.value });

    return (
        <>
            <div className="ahead">
                <div>
                    <h1>Usuarios</h1>
                    <p>Consulta las cuentas, asigna roles y activa o desactiva el acceso.</p>
                </div>
            </div>

            <div className="sumcards" role="group" aria-label="Filtrar usuarios">
                {Object.entries(GRUPOS).map(([k, g]) => (
                    <button key={k} type="button" aria-pressed={grupo === k} onClick={() => verGrupo(k)} style={g.color ? { '--c': g.color } : undefined}>
                        <span>{g.color && <i />}{g.nombre}</span>
                        <strong><CountUp value={users.filter(g.test).length} /></strong>
                    </button>
                ))}
            </div>

            <form className="atool" role="search" onSubmit={(e) => e.preventDefault()}>
                <label className="tf grow">
                    <span className="vh">Buscar por nombre o correo</span>
                    <input className="inp" name="q" type="search" value={filters.q} onChange={setF} placeholder="Buscar por nombre o correo, ej.: laura, @correo.co" />
                </label>
                <p className="tcount" aria-live="polite">{list.length} de {users.length}</p>
            </form>

            {list.length ? (
                <div className="box">
                    <table className="tbl">
                        <thead><tr><th>Usuario</th><th>Registro</th><th>Rol</th><th>Estado</th><th className="num">Acciones</th></tr></thead>
                        <tbody>
                            {list.map((u) => {
                                const isMe = me?.id_usuario === u.id_usuario;
                                return (
                                    <tr key={u.id_usuario}>
                                        <td className="first" data-l="Usuario">
                                            <div className="who">
                                                <span className="avatar" style={{ '--hue': tono(u.nombre) }}>{initials(u.nombre)}</span>
                                                <div title={`${u.nombre}\n${u.email}`}><b>{u.nombre}{isMe && ' (tú)'}</b><small>{u.email}</small></div>
                                            </div>
                                        </td>
                                        <td data-l="Registro">{dateCO(u.created_at)}</td>
                                        <td data-l="Rol">
                                            <label className="vh" htmlFor={`rol-${u.id_usuario}`}>Rol de {u.nombre}</label>
                                            <select
                                                className="sel"
                                                id={`rol-${u.id_usuario}`}
                                                value={u.rol}
                                                disabled={isMe}
                                                title={isMe ? 'No puedes cambiar tu propio rol' : undefined}
                                                onChange={(e) => changeRole(u, e.target.value)}
                                            >
                                                <option value="cliente">Cliente</option>
                                                <option value="admin">Administrador</option>
                                            </select>
                                        </td>
                                        <td data-l="Estado">{u.activo ? <span className="st on">Activa</span> : <span className="st off">Desactivada</span>}</td>
                                        <td data-l="Acciones">
                                            <div className="acts">
                                                <button
                                                    className={`btn btn-sm ${u.activo ? 'btn-outline' : 'btn-dark'}`}
                                                    disabled={isMe}
                                                    title={isMe ? 'No puedes desactivar tu propia cuenta' : undefined}
                                                    onClick={() => toggle(u)}
                                                >
                                                    {u.activo ? 'Desactivar' : 'Activar'}
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            ) : (
                <EmptyState title="Sin resultados">No hay usuarios que coincidan con la búsqueda.</EmptyState>
            )}
        </>
    );
}
