import { useCallback, useEffect, useRef, useState } from 'react';
import { useToast } from '../../hooks/useToast';
import AddressForm from '../../components/AddressForm';
import { EmptyState, Message } from '../../components/ui';
import { IconAdd, IconPin } from '../../components/Icons';
import { createAddress, deleteAddress, getAddresses, updateAddress } from '../../services/addresses.service';
import { EMPTY_DIRECCION, MAX_DIRECCIONES, datosDireccion, formularioDireccion, validarDireccion } from '../../utils/direccion';

// Mis direcciones: el cliente guarda hasta 5 y en el pago elige a cuál se envía
export default function AddressesPage() {
    const toast = useToast();
    const [list, setList] = useState(null);
    const [editing, setEditing] = useState(null); // 'nueva', el id que se edita o null
    const [form, setForm] = useState(EMPTY_DIRECCION);
    const [error, setError] = useState('');
    const [invalid, setInvalid] = useState([]);
    const [saving, setSaving] = useState(false);
    const [confirm, setConfirm] = useState(null);
    const formRef = useRef(null);

    const load = useCallback(async () => {
        try {
            setList(await getAddresses());
        } catch (err) {
            setError(err.message);
            setList([]);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    function open(d) {
        setEditing(d ? d.id_direccion : 'nueva');
        setForm(d ? formularioDireccion(d) : EMPTY_DIRECCION);
        setError('');
        setInvalid([]);
        setConfirm(null);
    }

    function close() {
        setEditing(null);
        setError('');
        setInvalid([]);
    }

    async function save(e) {
        e.preventDefault();
        if (saving) return;
        const problem = validarDireccion(form);
        if (problem) {
            setError(problem[0]);
            setInvalid(problem[1]);
            formRef.current?.querySelector(`[name="${problem[1][0]}"]`)?.focus();
            return;
        }
        setSaving(true);
        try {
            if (editing === 'nueva') await createAddress(datosDireccion(form));
            else await updateAddress(editing, datosDireccion(form));
            toast.show(editing === 'nueva' ? 'Dirección guardada' : 'Dirección actualizada');
            close();
            await load();
        } catch (err) {
            setError(err.message);
            setInvalid([]);
        } finally {
            setSaving(false);
        }
    }

    async function remove(d) {
        try {
            await deleteAddress(d.id_direccion);
            setConfirm(null);
            toast.show('Dirección borrada. Tus pedidos anteriores la conservan');
            await load();
        } catch (err) {
            toast.show(err.message);
        }
    }

    if (!list) return <p className="meta">Cargando tus direcciones</p>;

    const full = list.length >= MAX_DIRECCIONES;
    const formBox = (
        <form className="dirnew frm" ref={formRef} noValidate onSubmit={save}>
            <h3>{editing === 'nueva' ? 'Dirección nueva' : 'Editar dirección'}</h3>
            <Message kind="err">{error}</Message>
            <AddressForm value={form} onChange={setForm} invalid={invalid} idPrefix="md" />
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
                <button className="btn btn-primary" type="submit" disabled={saving}>{saving ? 'Guardando' : 'Guardar dirección'}</button>
                <button type="button" className="linkbtn" onClick={close}>Cancelar</button>
            </div>
        </form>
    );

    const canAdd = !full && editing === null;

    return (
        <div>
            <div className="acc-top">
                <div>
                    <h2 className="acc-h">Mis direcciones</h2>
                    <p className="meta" style={{ marginTop: 4 }}>{list.length} de {MAX_DIRECCIONES} guardadas. En el pago eliges a cuál se envía</p>
                </div>
                {list.length > 0 && canAdd && (
                    <button className="btn btn-outline btn-sm" onClick={() => open(null)}><IconAdd />Agregar dirección</button>
                )}
            </div>

            {!list.length && editing !== 'nueva' && (
                <EmptyState title="Aún no tienes direcciones" action={<button className="btn btn-primary" onClick={() => open(null)}>Agregar una dirección</button>}>
                    Guarda a dónde te enviamos los pedidos. También puedes agregarla cuando vayas a pagar.
                </EmptyState>
            )}

            {editing === 'nueva' && <div className="aform">{formBox}</div>}

            {list.length > 0 && (
                <ul className="alist">
                    {list.map((d) => (
                        <li key={d.id_direccion}>
                            {editing === d.id_direccion ? <div className="aform">{formBox}</div> : (
                                <div className="arow">
                                    <span className="apin"><IconPin /></span>
                                    <div className="atext">
                                        <b>{d.linea}</b>
                                        <small>{d.ciudad}</small>
                                        <small>Celular {d.telefono}</small>
                                    </div>
                                    <div className="aacts">
                                        {confirm === d.id_direccion ? (
                                            <>
                                                <span className="meta">¿Borrarla?</span>
                                                <button className="alink danger" onClick={() => remove(d)}>Sí, borrar</button>
                                                <button className="alink" onClick={() => setConfirm(null)}>No</button>
                                            </>
                                        ) : (
                                            <>
                                                <button className="alink" onClick={() => open(d)} aria-label={`Editar ${d.linea}`}>Editar</button>
                                                <button className="alink" onClick={() => setConfirm(d.id_direccion)} aria-label={`Borrar ${d.linea}`}>Borrar</button>
                                            </>
                                        )}
                                    </div>
                                </div>
                            )}
                        </li>
                    ))}
                </ul>
            )}

            {full && editing === null && (
                <p className="meta" style={{ marginTop: 16 }}>Llegaste al máximo de {MAX_DIRECCIONES} direcciones. Borra una para agregar otra.</p>
            )}
        </div>
    );
}
