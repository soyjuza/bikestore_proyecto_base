import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useCart } from '../hooks/useCart';
import ProductCard from '../components/ProductCard';
import { Breadcrumbs, EmptyState, Stepper } from '../components/ui';
import { TIPOS, categoriaById } from '../data/seed';
import { money, urlImagen } from '../utils/format';

// RF-05: detalle del producto con galería, zoom, existencias, cantidad y productos relacionados
export default function ProductDetailPage() {
    const { id } = useParams();
    const { products, productsLoaded, qtyOf, add } = useCart();
    const [qty, setQty] = useState(1);
    const [view, setView] = useState(0);
    const [zoom, setZoom] = useState(false);

    useEffect(() => {
        setQty(1);
        setView(0);
        setZoom(false);
    }, [id]);

    const p = products.find((x) => x.id_producto === Number(id));

    if (!productsLoaded) return <div className="view" />;

    if (!p) {
        return (
            <div className="view">
                <section className="wrap pagehead">
                    <Breadcrumbs items={[['/', 'Inicio'], ['/catalogo', 'Catálogo'], ['', 'No disponible']]} />
                    <EmptyState
                        title="Producto no disponible"
                        style={{ marginBlock: '24px 80px' }}
                        action={<Link className="btn btn-primary" to="/catalogo">Volver al catálogo</Link>}
                    >
                        Este producto ya no está en el catálogo.
                    </EmptyState>
                </section>
            </div>
        );
    }

    const c = categoriaById(p.categoria);
    const out = p.stock <= 0;
    const inCart = qtyOf(p.id_producto);
    const room = Math.max(0, p.stock - inCart);
    const q = Math.min(qty, Math.max(1, room));
    // galería: la foto principal y luego las adicionales que subió el administrador
    const fotos = [
        { src: urlImagen(p.imagen), foto: false },
        ...(p.imagenes || []).map((i) => ({ src: urlImagen(i.archivo), foto: i.archivo === p.foto }))
    ];
    const actual = fotos[Math.min(view, fotos.length - 1)];
    const related = products.filter((x) => x.categoria === p.categoria && x.id_producto !== p.id_producto).slice(0, 4);

    function addToCart() {
        add(p, q);
        setQty(1);
    }

    // Zoom con clic: un clic amplía hacia el punto señalado y otro clic (o sacar el mouse) lo quita.
    // Mientras está ampliada, mover el cursor recorre la foto.
    function clickZoom(e) {
        moveZoom(e);
        setZoom((z) => !z);
    }

    function moveZoom(e) {
        const box = e.currentTarget;
        const img = box.querySelector('img');
        if (!img || !img.offsetWidth) return;
        const r = box.getBoundingClientRect();
        const pct = (v) => `${Math.min(100, Math.max(0, v * 100)).toFixed(1)}%`;
        box.style.setProperty('--zx', pct((e.clientX - r.left - img.offsetLeft) / img.offsetWidth));
        box.style.setProperty('--zy', pct((e.clientY - r.top - img.offsetTop) / img.offsetHeight));
    }

    let stockLine;
    if (out) stockLine = <p className="stockline out"><i />Agotado. Este producto no tiene unidades disponibles por ahora.</p>;
    else if (p.stock <= 3) stockLine = <p className="stockline low"><i />Quedan {p.stock} unidades</p>;
    else stockLine = <p className="stockline"><i />{p.stock} unidades disponibles</p>;

    return (
        <div className="view">
            <section className="wrap pagehead">
                <Breadcrumbs items={[['/', 'Inicio'], ['/catalogo', 'Catálogo'], ['', p.nombre]]} />
            </section>

            <section className="wrap pgrid">
                <div className={`gal${fotos.length > 1 ? '' : ' solo'}`}>
                    {fotos.length > 1 && (
                        <div className="thumbs" role="group" aria-label="Fotos del producto">
                            {fotos.map((f, i) => (
                                <button key={f.src} className="tbtn" aria-pressed={view === i} aria-label={`Ver la foto ${i + 1} de ${fotos.length}`}
                                    onClick={() => { setView(i); setZoom(false); }}>
                                    <img className={f.foto ? 'photo' : undefined} src={f.src} alt="" loading="lazy" decoding="async" />
                                </button>
                            ))}
                        </div>
                    )}
                    <div className={`media zoom${zoom ? ' on' : ''}${out ? ' out' : ''}`} onClick={clickZoom} onMouseMove={zoom ? moveZoom : undefined} onMouseLeave={() => setZoom(false)}>
                        <img className={actual.foto ? 'photo' : undefined} src={actual.src} alt={p.nombre} decoding="async" />
                        {out && <span className="flag">Agotado</span>}
                    </div>
                    <p className="zhint">Haz clic en la foto para ampliarla y otra vez para alejarla.</p>
                </div>

                <div className="buybox">
                    <div>
                        <p className="ptype">{TIPOS[p.categoria] || c.nombre}</p>
                        <h1 className="ptitle">{p.nombre}</h1>
                    </div>
                    <p className="pricebig">{money(p.precio)}</p>
                    {stockLine}

                    {!out && (
                        <div>
                            <p className="optlabel">Cantidad</p>
                            <div className="buyrow">
                                <Stepper
                                    value={q}
                                    canDec={q > 1}
                                    canInc={q < room}
                                    onDec={() => setQty(Math.max(1, q - 1))}
                                    onInc={() => setQty(q + 1)}
                                />
                                <button className="btn btn-primary btn-block" disabled={room <= 0} onClick={addToCart}>
                                    Agregar al carrito
                                </button>
                            </div>
                            {inCart > 0 && (
                                <p className="fine" style={{ marginTop: 10 }}>
                                    Ya tienes {inCart} en el carrito.{room <= 0 && ' Agregaste todas las unidades disponibles.'}
                                </p>
                            )}
                        </div>
                    )}

                    <p className="fine sep">Puedes agregar al carrito sin cuenta. Para pagar te pediremos iniciar sesión.</p>
                </div>
            </section>

            <section className="wrap">
                <div className="pdetails">
                    <div>
                        <h2>Características</h2>
                        <dl className="specs">
                            <div><dt>Categoría</dt><dd>{c.nombre}</dd></div>
                            <div><dt>Tipo</dt><dd>{TIPOS[p.categoria] || c.nombre}</dd></div>
                            <div><dt>Referencia</dt><dd>P{String(p.id_producto).padStart(2, '0')}</dd></div>
                            <div><dt>Disponibilidad</dt><dd>{out ? 'Agotado' : `${p.stock} ${p.stock === 1 ? 'unidad' : 'unidades'}`}</dd></div>
                            <div><dt>Pago</dt><dd>Con tu cuenta, al finalizar</dd></div>
                        </dl>
                    </div>
                    <div>
                        <h2>Descripción</h2>
                        <p className="pdesc">{p.descripcion}</p>
                    </div>
                </div>
            </section>

            {related.length > 0 && (
                <section className="sec sec-tight">
                    <div className="wrap">
                        <div className="chead">
                            <h2 className="h2" style={{ fontSize: 'clamp(1.8rem,3.4vw,2.6rem)' }}>Más en {c.nombre}</h2>
                            <Link className="btn btn-outline" to={`/catalogo?categoria=${c.id}`}>Ver la categoría</Link>
                        </div>
                        <div className="grid g4">
                            {related.map((x, i) => <ProductCard key={x.id_producto} product={x} index={i} />)}
                        </div>
                    </div>
                </section>
            )}
        </div>
    );
}
