import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useCart } from '../../hooks/useCart';
import { useToast } from '../../hooks/useToast';
import { EmptyState, Field, Message, ProductImage } from '../../components/ui';
import { CATEGORIAS, categoriaById } from '../../data/seed';
import {
    addProductImages, createProduct, getProducts, makeProductImagePrincipal, removeProductImage, setProductActive, sortProductImages, updateProduct
} from '../../services/products.service';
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
const MAX_FOTOS = 6; // la principal + 5 adicionales
const MAX_NOMBRE = 120;
const MAX_DESCRIPCION = 2000;

let siguienteClave = 0;
const clave = () => `f${++siguienteClave}`;

// Fotos que ya tiene el producto: la principal y las adicionales de la galería
function fotosIniciales(product) {
    if (!product) return [];
    return [
        { key: clave(), tipo: 'principal', url: urlImagen(product.imagen) },
        ...(product.imagenes || []).map((i) => ({ key: clave(), tipo: 'extra', id_imagen: i.id_imagen, url: urlImagen(i.archivo) }))
    ];
}

// Guarda las fotos en el servidor. La primera de la lista es la principal y las demás quedan en ese orden.
// Primero se quitan las que el admin borró, así nunca se pasa del límite de 5 adicionales.
async function guardarFotos(id, fotos, quitadas, principalQuitada) {
    for (const idImagen of quitadas) await removeProductImage(id, idImagen);

    // a qué fila de producto_imagenes corresponde cada foto de la lista
    const fila = new Map(fotos.filter((f) => f.tipo === 'extra').map((f) => [f.key, f.id_imagen]));
    const anterior = fotos.find((f) => f.tipo === 'principal'); // la principal de antes, si se dejó
    const primera = fotos[0];

    if (primera.tipo === 'extra') {
        // la adicional pasa a principal; la principal de antes queda guardada en esa misma fila
        await makeProductImagePrincipal(id, primera.id_imagen);
        if (principalQuitada) await removeProductImage(id, primera.id_imagen);
        else if (anterior) fila.set(anterior.key, primera.id_imagen);
        fila.delete(primera.key);
    }

    // si la principal nueva no se envió con el producto, se sube como adicional y luego se vuelve principal
    const subirPrimera = primera.tipo === 'nueva' && !primera.enviada;
    const nuevas = [...(subirPrimera ? [primera] : []), ...fotos.slice(1).filter((f) => f.tipo === 'nueva')];
    let producto = null;
    if (nuevas.length) {
        producto = await addProductImages(id, nuevas.map((f) => f.file));
        const subidas = producto.imagenes.slice(-nuevas.length);
        nuevas.forEach((f, i) => fila.set(f.key, subidas[i].id_imagen));
        if (subirPrimera) {
            producto = await makeProductImagePrincipal(id, fila.get(primera.key));
            if (anterior) fila.set(anterior.key, fila.get(primera.key));
            fila.delete(primera.key);
        }
    }

    // el orden de las adicionales, tal como quedó en pantalla
    const ids = fotos.slice(1).map((f) => fila.get(f.key)).filter(Boolean);
    if (ids.length > 1) await sortProductImages(id, ids);
}

// Formulario del diálogo «Nuevo / Editar producto» (RF-17, RF-18, RF-19).
// Izquierda: las fotos (arrastrar varias, escoger la principal, quitar) y la tarjeta tal como se verá en la tienda.
function ProductForm({ product, onSaved, onCancel }) {
    const isNew = !product;
    const [form, setForm] = useState(() => (product
        ? { nombre: product.nombre, descripcion: product.descripcion, categoria: product.categoria, precio: String(product.precio), stock: String(product.stock) }
        : EMPTY));
    const [fotos, setFotos] = useState(() => fotosIniciales(product));
    const [quitadas, setQuitadas] = useState([]);
    const [principalQuitada, setPrincipalQuitada] = useState(false);
    const [arrastrando, setArrastrando] = useState(false);
    const [error, setError] = useState('');
    const [invalid, setInvalid] = useState([]);
    const [saving, setSaving] = useState(false);
    const fileRef = useRef(null);
    const urls = useRef([]);

    // las URL temporales de las fotos elegidas se liberan al cerrar el formulario
    useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

    function change(e) {
        setForm({ ...form, [e.target.name]: e.target.value });
    }

    function fail(message, fields) {
        setError(message);
        setInvalid(fields);
    }

    function agregar(lista) {
        const archivos = [...(lista || [])];
        if (!archivos.length) return;
        const malas = archivos.filter((f) => !TIPOS_IMAGEN.includes(f.type));
        const pesadas = archivos.filter((f) => TIPOS_IMAGEN.includes(f.type) && f.size > 2 * 1024 * 1024);
        const buenas = archivos.filter((f) => TIPOS_IMAGEN.includes(f.type) && f.size <= 2 * 1024 * 1024);
        const caben = buenas.slice(0, MAX_FOTOS - fotos.length);
        const avisos = [];
        if (malas.length) avisos.push(`${malas.length === 1 ? 'Un archivo no es' : `${malas.length} archivos no son`} jpg, png o webp.`);
        if (pesadas.length) avisos.push(`${pesadas.length === 1 ? 'Una foto pesa' : `${pesadas.length} fotos pesan`} más de 2 MB.`);
        if (buenas.length > caben.length) avisos.push(`Solo caben ${MAX_FOTOS} fotos por producto.`);
        if (caben.length) {
            setFotos((actual) => [...actual, ...caben.map((file) => {
                const url = URL.createObjectURL(file);
                urls.current.push(url);
                return { key: clave(), tipo: 'nueva', file, url };
            })]);
        }
        setError(avisos.join(' '));
        setInvalid(avisos.length && !caben.length ? ['imagen'] : []);
        if (fileRef.current) fileRef.current.value = '';
    }

    function quitar(foto) {
        if (foto.tipo === 'extra') setQuitadas((q) => [...q, foto.id_imagen]);
        if (foto.tipo === 'principal') setPrincipalQuitada(true);
        setFotos((actual) => actual.filter((f) => f.key !== foto.key));
    }

    function hacerPrincipal(foto) {
        setFotos((actual) => [foto, ...actual.filter((f) => f.key !== foto.key)]);
    }

    // mover una foto a la izquierda o a la derecha con las flechas del teclado o arrastrándola
    function mover(desde, hasta) {
        if (hasta < 0 || hasta >= fotos.length || desde === hasta) return;
        setFotos((actual) => {
            const copia = [...actual];
            const [f] = copia.splice(desde, 1);
            copia.splice(hasta, 0, f);
            return copia;
        });
    }

    function soltar(e) {
        e.preventDefault();
        setArrastrando(false);
        if (e.dataTransfer.files?.length) agregar(e.dataTransfer.files);
    }

    async function submit(e) {
        e.preventDefault();
        const { nombre, descripcion, precio, stock } = form;
        if (!fotos.length) return fail('Agregue al menos una foto del producto.', ['imagen']);
        if (!nombre.trim() || !descripcion.trim() || precio === '' || stock === '') {
            return fail('Complete todos los campos.', [!nombre.trim() ? 'nombre' : !descripcion.trim() ? 'descripcion' : precio === '' ? 'precio' : 'stock']);
        }
        if (!(Number(precio) > 0)) return fail('El precio debe ser mayor que cero.', ['precio']);
        if (!/^\d+$/.test(stock)) return fail('Las existencias deben ser un número entero mayor o igual a cero.', ['stock']);

        setSaving(true);
        try {
            // la principal nueva viaja con el producto cuando es un producto nuevo o cuando la de antes se quitó
            const primera = fotos[0];
            const enviar = primera.tipo === 'nueva' && (isNew || principalQuitada);
            const lista = fotos.map((f, i) => (i === 0 && enviar ? { ...f, enviada: true } : f));
            const data = { ...form, nombre: nombre.trim(), descripcion: descripcion.trim(), imagenFile: enviar ? primera.file : null };
            const saved = isNew ? await createProduct(data) : await updateProduct(product.id_producto, data);
            const ordenAntes = fotosIniciales(product).map((f) => f.url).join('|');
            const cambiaronFotos = lista.some((f) => f.tipo === 'nueva') || quitadas.length || lista.map((f) => f.url).join('|') !== ordenAntes;
            if (cambiaronFotos) {
                await guardarFotos(saved.id_producto, lista, quitadas, principalQuitada && !enviar);
            }
            onSaved(saved, isNew);
        } catch (err) {
            fail(err.message, []);
            setSaving(false);
        }
    }

    const principal = fotos[0];
    const stockNum = form.stock === '' ? null : Number(form.stock);
    const precioNum = Number(form.precio) || 0;
    const bad = (n) => invalid.includes(n);
    const caben = MAX_FOTOS - fotos.length;

    return (
        <form className="dlg frm pform" noValidate onSubmit={submit}>
            <header className="phead">
                <h2 id="dlg-t">{isNew ? 'Nuevo producto' : 'Editar producto'}</h2>
                <button type="button" className="pclose" onClick={onCancel} aria-label="Cerrar sin guardar">×</button>
            </header>

            <div className="pbody">
                <div className="pside"
                    onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setArrastrando(true); } }}
                    onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setArrastrando(false); }}
                    onDrop={soltar}
                >
                    <input ref={fileRef} className="vh" id="pf-img" type="file" multiple accept={TIPOS_IMAGEN.join(',')}
                        onChange={(e) => agregar(e.target.files)} aria-invalid={bad('imagen') || undefined} />

                    <div className="lrow">
                        <span className="legend">Fotos</span>
                        <small>{fotos.length}/{MAX_FOTOS}</small>
                    </div>

                    {principal ? (
                        <div className={`drop has${arrastrando ? ' over' : ''}`}>
                            <img src={principal.url} alt="Foto principal del producto" />
                            <span className="ptag">Principal</span>
                            {arrastrando && <span className="dropcover">Suelta las fotos para agregarlas</span>}
                        </div>
                    ) : (
                        <label htmlFor="pf-img" className={`drop${arrastrando ? ' over' : ''}${bad('imagen') ? ' bad' : ''}`}>
                            <span className="dropmsg">
                                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 16.5V19a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-2.5M12 4v11m0-11-4 4m4-4 4 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
                                <b>Arrastra las fotos aquí</b>
                                <span>o haz clic para elegirlas (puedes escoger varias)</span>
                                <small>jpg, png o webp, máximo 2 MB cada una</small>
                            </span>
                        </label>
                    )}

                    {fotos.length > 0 && (
                        <ul className="pthumbs" aria-label="Fotos del producto. La primera es la principal">
                            {fotos.map((f, i) => (
                                <li key={f.key} className={i === 0 ? 'main' : ''} draggable
                                    onDragStart={(e) => { e.dataTransfer.setData('text/plain', String(i)); e.dataTransfer.effectAllowed = 'move'; }}
                                    onDragOver={(e) => { if (!e.dataTransfer.types.includes('Files')) e.preventDefault(); }}
                                    onDrop={(e) => { const desde = e.dataTransfer.getData('text/plain'); if (desde !== '') { e.preventDefault(); e.stopPropagation(); mover(Number(desde), i); } }}
                                >
                                    <img src={f.url} alt={`Foto ${i + 1}${i === 0 ? ', principal' : ''}`} />
                                    {i === 0 ? (
                                        <span className="pnum">★</span>
                                    ) : (
                                        <button type="button" className="pstar" onClick={() => hacerPrincipal(f)} title="Usar como foto principal" aria-label={`Usar la foto ${i + 1} como principal`}>★</button>
                                    )}
                                    <button type="button" className="pdel" onClick={() => quitar(f)} title="Quitar foto" aria-label={`Quitar la foto ${i + 1}`}>×</button>
                                </li>
                            ))}
                            {caben > 0 && (
                                <li className="padd">
                                    <button type="button" onClick={() => fileRef.current?.click()} aria-label="Agregar fotos">
                                        <span aria-hidden="true">+</span>
                                        <small>Agregar</small>
                                    </button>
                                </li>
                            )}
                        </ul>
                    )}
                    {fotos.length > 1 && <p className="hint">Toca ★ para escoger la principal (la del catálogo) o arrastra las fotos para ordenarlas.</p>}

                    <p className="plabel">Así se verá en la tienda</p>
                    <article className={`card pcard${stockNum === 0 ? ' out' : ''}`} aria-hidden="true">
                        <div className="media">
                            {principal ? <img src={principal.url} alt="" /> : <span className="pnoimg">Sin foto</span>}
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
                                        onClick={() => setForm({ ...form, categoria: c.id })}>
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
    const [filters, setFilters] = useState({ q: '', categoria: 'todas' });
    const [params, setParams] = useSearchParams();
    // el grupo (tarjetas de arriba) va en la dirección: /admin/productos?grupo=bajo, así el menú de la izquierda lleva directo
    const grupo = GRUPOS[params.get('grupo')] ? params.get('grupo') : 'todos';
    const verGrupo = (k) => {
        if (k === 'todos') params.delete('grupo');
        else params.set('grupo', k);
        setParams(params, { replace: true });
    };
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
        && GRUPOS[grupo].test(p));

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
                    <button key={k} type="button" aria-pressed={grupo === k} onClick={() => verGrupo(k)} style={g.color ? { '--c': g.color } : undefined}>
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
