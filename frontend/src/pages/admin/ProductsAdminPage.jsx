import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useCart } from '../../hooks/useCart';
import { useToast } from '../../hooks/useToast';
import { EmptyState, Field, Message, ProductImage } from '../../components/ui';
import { CATEGORIAS, categoriaById } from '../../data/seed';
import { createProduct, getProducts, setProductActive, updateProduct } from '../../services/products.service';
import { money, urlImagen } from '../../utils/format';
import { CountUp, StockMeter } from '../../components/admin/Charts';
import { Availability } from '../../components/ProductCard';
import { avisarCambio } from './AdminLayout';

// Tarjetas de arriba: cada una es un filtro
const GRUPOS = {
    todos: { nombre: 'Todos', test: () => true },
    activos: { nombre: 'Activos', color: 'var(--green)', test: (p) => p.activo },
    bajo: { nombre: 'Stock bajo', color: 'var(--amber)', test: (p) => p.activo && p.stock > 0 && p.stock <= 3 },
    agotados: { nombre: 'Agotados', color: 'var(--accent)', test: (p) => p.activo && p.stock <= 0 },
    inactivos: { nombre: 'Inactivos', color: 'var(--muted2)', test: (p) => !p.activo }
};

const EMPTY = { nombre: '', descripcion: '', categoria: 'montana', precio: '', stock: '' };

function Status({ p }) {
    if (!p.activo) return <span className="st off">Inactivo</span>;
    if (p.stock <= 0) return <span className="st out">Agotado</span>;
    if (p.stock <= 3) return <span className="st low">Stock bajo</span>;
    return <span className="st on">Activo</span>;
}

const TIPOS_IMAGEN = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_NOMBRE = 120;
const MAX_DESCRIPCION = 2000;

// Formulario del diálogo «Nuevo / Editar producto» (RF-17, RF-18, RF-19).
// Izquierda: la foto (arrastrar o elegir) y la tarjeta tal como se verá en la tienda. Derecha: los datos.
function ProductForm({ product, onSaved, onCancel }) {
    const isNew = !product;
    const original = product ? urlImagen(product.imagen) : null;
    const [form, setForm] = useState(() => (product
        ? { nombre: product.nombre, descripcion: product.descripcion, categoria: product.categoria, precio: String(product.precio), stock: String(product.stock) }
        : EMPTY));
    const [file, setFile] = useState(null);
    const [preview, setPreview] = useState(original);
    const [arrastrando, setArrastrando] = useState(false);
    const [error, setError] = useState('');
    const [invalid, setInvalid] = useState([]);
    const [saving, setSaving] = useState(false);
    const fileRef = useRef(null);

    // la URL temporal de la foto elegida se libera al cambiarla o al cerrar
    useEffect(() => () => { if (preview && preview.startsWith('blob:')) URL.revokeObjectURL(preview); }, [preview]);

    function change(e) {
        setForm({ ...form, [e.target.name]: e.target.value });
    }

    function fail(message, fields) {
        setError(message);
        setInvalid(fields);
    }

    function elegir(f) {
        if (!f) return;
        if (!TIPOS_IMAGEN.includes(f.type)) return fail('Formato de imagen no permitido (solo jpg, png o webp).', ['imagen']);
        if (f.size > 2 * 1024 * 1024) return fail('La imagen no puede pesar más de 2 MB.', ['imagen']);
        setFile(f);
        setPreview(URL.createObjectURL(f));
        setError('');
        setInvalid([]);
    }

    function quitar() {
        setFile(null);
        setPreview(original);
        if (fileRef.current) fileRef.current.value = '';
    }

    function soltar(e) {
        e.preventDefault();
        setArrastrando(false);
        elegir(e.dataTransfer.files?.[0]);
    }

    async function submit(e) {
        e.preventDefault();
        const { nombre, descripcion, precio, stock } = form;
        if (isNew && !file) return fail('Agregue una imagen del producto.', ['imagen']);
        if (!nombre.trim() || !descripcion.trim() || precio === '' || stock === '') {
            return fail('Complete todos los campos.', [!nombre.trim() ? 'nombre' : !descripcion.trim() ? 'descripcion' : precio === '' ? 'precio' : 'stock']);
        }
        if (!(Number(precio) > 0)) return fail('El precio debe ser mayor que cero.', ['precio']);
        if (!/^\d+$/.test(stock)) return fail('Las existencias deben ser un número entero mayor o igual a cero.', ['stock']);

        setSaving(true);
        try {
            const data = { ...form, nombre: nombre.trim(), descripcion: descripcion.trim(), imagenFile: file };
            const saved = isNew ? await createProduct(data) : await updateProduct(product.id_producto, data);
            onSaved(saved, isNew);
        } catch (err) {
            fail(err.message, []);
            setSaving(false);
        }
    }

    const stockNum = form.stock === '' ? null : Number(form.stock);
    const precioNum = Number(form.precio) || 0;
    const bad = (n) => invalid.includes(n);

    return (
        <form className="dlg frm pform" noValidate onSubmit={submit}>
            <header className="phead">
                <h2 id="dlg-t">{isNew ? 'Nuevo producto' : 'Editar producto'}</h2>
                <button type="button" className="pclose" onClick={onCancel} aria-label="Cerrar sin guardar">×</button>
            </header>

            <div className="pbody">
                <div className="pside">
                    <label
                        className={`drop${preview ? ' has' : ''}${arrastrando ? ' over' : ''}${bad('imagen') ? ' bad' : ''}`}
                        onDragOver={(e) => { e.preventDefault(); setArrastrando(true); }}
                        onDragLeave={() => setArrastrando(false)}
                        onDrop={soltar}
                    >
                        <input ref={fileRef} className="vh" id="pf-img" type="file" accept={TIPOS_IMAGEN.join(',')}
                            onChange={(e) => elegir(e.target.files?.[0])} aria-invalid={bad('imagen') || undefined} />
                        {preview ? (
                            <img src={preview} alt="Vista previa de la imagen del producto" />
                        ) : (
                            <span className="dropmsg">
                                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 16.5V19a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-2.5M12 4v11m0-11-4 4m4-4 4 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
                                <b>Arrastra la foto aquí</b>
                                <span>o haz clic para elegirla</span>
                                <small>jpg, png o webp, máximo 2 MB</small>
                            </span>
                        )}
                    </label>
                    {preview && (
                        <div className="dropacts">
                            <button type="button" className="linkbtn" onClick={() => fileRef.current?.click()}>Cambiar imagen</button>
                            {file && <button type="button" className="linkbtn" onClick={quitar}>{isNew ? 'Quitar' : 'Volver a la actual'}</button>}
                        </div>
                    )}

                    <p className="plabel">Así se verá en la tienda</p>
                    <article className={`card pcard${stockNum === 0 ? ' out' : ''}`} aria-hidden="true">
                        <div className="media">
                            {preview ? <img src={preview} alt="" /> : <span className="pnoimg">Sin imagen</span>}
                            {stockNum === 0 && <span className="flag">Agotado</span>}
                        </div>
                        <div className="cbody">
                            <p className="cmeta">{categoriaById(form.categoria).nombre}</p>
                            <p className="cname">{form.nombre.trim() || 'Nombre del producto'}</p>
                            <div className="cbuy">
                                <span className="price">{precioNum > 0 ? money(precioNum) : '$0'}</span>
                                {stockNum !== null && <Availability stock={stockNum} />}
                            </div>
                        </div>
                    </article>
                </div>

                <div className="pmain">
                    <Message kind="err">{error}</Message>

                    <fieldset className="pgroup">
                        <legend>Información</legend>
                        <div className="field">
                            <div className="lrow"><label htmlFor="pf-name">Nombre</label><small>{form.nombre.length}/{MAX_NOMBRE}</small></div>
                            <input className="inp" id="pf-name" name="nombre" value={form.nombre} onChange={change} maxLength={MAX_NOMBRE}
                                placeholder="Bicicleta MTB Trail 29" aria-invalid={bad('nombre') || undefined} autoFocus />
                        </div>
                        <div className="field">
                            <span className="legend" id="pf-cat-l">Categoría</span>
                            <div className="pcats" role="radiogroup" aria-labelledby="pf-cat-l">
                                {CATEGORIAS.map((c) => (
                                    <button key={c.id} type="button" className="pcat" role="radio" aria-checked={form.categoria === c.id}
                                        aria-pressed={form.categoria === c.id} onClick={() => setForm({ ...form, categoria: c.id })}>
                                        {c.nombre}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <div className="field">
                            <div className="lrow"><label htmlFor="pf-desc">Descripción</label><small>{form.descripcion.length}/{MAX_DESCRIPCION}</small></div>
                            <textarea className="inp" id="pf-desc" name="descripcion" value={form.descripcion} onChange={change} maxLength={MAX_DESCRIPCION}
                                placeholder="Materiales, talla, cambios, para qué tipo de uso…" aria-invalid={bad('descripcion') || undefined} />
                        </div>
                    </fieldset>

                    <fieldset className="pgroup">
                        <legend>Precio e inventario</legend>
                        <div className="two">
                            <Field id="pf-price" name="precio" label="Precio (COP)" soloDigitos maxLength={9} placeholder="2500000"
                                value={form.precio} onChange={change} invalid={bad('precio')}
                                hint={precioNum > 0 ? `Se mostrará como ${money(precioNum)}` : 'Sin puntos ni signo $'} />
                            <Field id="pf-stock" name="stock" label="Existencias" soloDigitos maxLength={6} placeholder="5"
                                value={form.stock} onChange={change} invalid={bad('stock')}
                                hint={stockNum === null ? 'Unidades disponibles para vender' : stockNum === 0 ? 'Saldrá como agotado' : stockNum <= 3 ? 'Saldrá como stock bajo' : 'Disponible para la venta'} />
                        </div>
                    </fieldset>
                </div>
            </div>

            <footer className="pfoot">
                <button type="button" className="btn btn-outline" onClick={onCancel}>Cancelar</button>
                <button className="btn btn-primary" type="submit" disabled={saving}>{saving ? 'Guardando…' : 'Guardar producto'}</button>
            </footer>
        </form>
    );
}

// RF-17..20: gestión de productos (crear, editar, inactivar)
export default function ProductsAdminPage() {
    const toast = useToast();
    const { refreshProducts } = useCart();
    const [products, setProducts] = useState([]);
    const [filters, setFilters] = useState({ q: '', categoria: 'todas', estado: 'todos' });
    const [params, setParams] = useSearchParams();
    const [editing, setEditing] = useState(undefined); // undefined: cerrado, null: nuevo, objeto: editar
    const dialogRef = useRef(null);

    const load = useCallback(async () => {
        try {
            setProducts(await getProducts({ incluirInactivos: true }));
        } catch (err) {
            toast.show(err.message);
        }
    }, [toast]);

    useEffect(() => {
        load();
    }, [load]);

    // /admin/productos?editar=3 abre ese producto (lo usa «Reponer» en el tablero)
    useEffect(() => {
        const id = Number(params.get('editar'));
        if (!id || !products.length) return;
        const p = products.find((x) => x.id_producto === id);
        if (p) setEditing(p);
        params.delete('editar');
        setParams(params, { replace: true });
    }, [params, products, setParams]);

    useEffect(() => {
        const d = dialogRef.current;
        if (editing !== undefined && !d.open) d.showModal();
        if (editing === undefined && d.open) d.close();
    }, [editing]);

    async function afterChange() {
        await load();
        refreshProducts();
        avisarCambio();
    }

    async function toggle(p) {
        try {
            await setProductActive(p.id_producto, !p.activo);
            await afterChange();
            toast.show(
                !p.activo ? `${p.nombre} quedó activo y vuelve a aparecer en el catálogo` : `${p.nombre} quedó inactivo y ya no aparece en el catálogo`,
                'Deshacer',
                async () => {
                    await setProductActive(p.id_producto, p.activo);
                    afterChange();
                }
            );
        } catch (err) {
            toast.show(err.message);
        }
    }

    function saved(p, isNew) {
        setEditing(undefined);
        afterChange();
        toast.show(isNew ? `${p.nombre} quedó registrado y ya aparece en el catálogo` : `Cambios guardados en ${p.nombre}`);
    }

    const q = filters.q.trim().toLowerCase();
    const list = products.filter((p) => (!q || p.nombre.toLowerCase().includes(q))
        && (filters.categoria === 'todas' || p.categoria === filters.categoria)
        && GRUPOS[filters.estado].test(p));

    const setF = (e) => setFilters({ ...filters, [e.target.name]: e.target.value });

    return (
        <>
            <div className="ahead">
                <div>
                    <h1>Productos</h1>
                    <p>Registra productos, actualiza precios y existencias, e inactiva los que ya no se venden.</p>
                </div>
                <button className="btn btn-primary" onClick={() => setEditing(null)}>Nuevo producto</button>
            </div>

            <div className="sumcards" role="group" aria-label="Filtrar productos">
                {Object.entries(GRUPOS).map(([k, g]) => (
                    <button key={k} type="button" aria-pressed={filters.estado === k} onClick={() => setFilters({ ...filters, estado: k })} style={g.color ? { '--c': g.color } : undefined}>
                        <span>{g.color && <i />}{g.nombre}</span>
                        <strong><CountUp value={products.filter(g.test).length} /></strong>
                    </button>
                ))}
            </div>

            <form className="atool" role="search" onSubmit={(e) => e.preventDefault()}>
                <label className="tf grow">
                    <span className="vh">Buscar por nombre</span>
                    <input className="inp" name="q" type="search" value={filters.q} onChange={setF} placeholder="Buscar por nombre, ej.: casco, MTB" />
                </label>
                <label className="tf">
                    <span>Categoría</span>
                    <select className="sel" name="categoria" value={filters.categoria} onChange={setF}>
                        <option value="todas">Todas</option>
                        {CATEGORIAS.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                    </select>
                </label>
                <p className="tcount" aria-live="polite">{list.length} de {products.length}</p>
            </form>

            {list.length ? (
                <div className="box">
                    <table className="tbl">
                        <thead><tr><th>Producto</th><th className="num">Precio</th><th>Existencias</th><th>Estado</th><th className="num">Acciones</th></tr></thead>
                        <tbody>
                            {list.map((p) => (
                                <tr key={p.id_producto}>
                                    <td className="first" data-l="Producto">
                                        <div className="who">
                                            <span className="thumb"><ProductImage product={p} decorative /></span>
                                            <div><b>{p.nombre}</b><small>{categoriaById(p.categoria).nombre}</small></div>
                                        </div>
                                    </td>
                                    <td className="num" data-l="Precio">{money(p.precio)}</td>
                                    <td data-l="Existencias"><div className="stkcell"><b>{p.stock}</b><StockMeter stock={p.stock} max={20} /></div></td>
                                    <td data-l="Estado"><Status p={p} /></td>
                                    <td data-l="Acciones">
                                        <div className="acts">
                                            <button className="btn btn-outline btn-sm" onClick={() => setEditing(p)}>Editar</button>
                                            <button className={`btn btn-sm ${p.activo ? 'btn-outline' : 'btn-dark'}`} onClick={() => toggle(p)}>
                                                {p.activo ? 'Inactivar' : 'Activar'}
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            ) : (
                <EmptyState title="Sin resultados">No hay productos que coincidan con la búsqueda.</EmptyState>
            )}

            <dialog className="dlg-wide" ref={dialogRef} aria-labelledby="dlg-t" onClose={() => setEditing(undefined)}>
                {editing !== undefined && (
                    <ProductForm
                        key={editing ? editing.id_producto : 'nuevo'}
                        product={editing}
                        onSaved={saved}
                        onCancel={() => setEditing(undefined)}
                    />
                )}
            </dialog>
        </>
    );
}
