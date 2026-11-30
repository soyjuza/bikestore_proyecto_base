import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useToast } from '../../hooks/useToast';
import { EmptyState, ProductImage } from '../../components/ui';
import { CountUp, EstadoChip, SalesChart, StatusDonut, StockMeter, TopProducts } from '../../components/admin/Charts';
import { CATEGORIAS, categoriaById } from '../../data/seed';
import { exportExcel, getDashboard } from '../../services/reports.service';
import { ESTADOS } from '../account/orderStatus';
import { dateCO, isoDate, money, today } from '../../utils/format';

const INICIO_TIENDA = '2026-08-01';

// Rangos rápidos de la barra de filtros
function rangos() {
    const hoy = today();
    const d = new Date(hoy + 'T00:00:00');
    const mes = isoDate(new Date(d.getFullYear(), d.getMonth(), 1));
    const tres = isoDate(new Date(d.getFullYear(), d.getMonth() - 2, 1));
    return [
        ['Este mes', mes, hoy],
        ['Últimos 3 meses', tres < INICIO_TIENDA ? INICIO_TIENDA : tres, hoy],
        ['Todo', INICIO_TIENDA, hoy]
    ];
}

// Comparación contra el periodo anterior de igual duración. Si antes no hubo nada, no se muestra.
function Delta({ now, before }) {
    if (!before) return null;
    const pct = Math.round(((now - before) / before) * 100);
    if (!pct) return <em className="delta flat" title="Igual que el periodo anterior de la misma duración">sin cambio</em>;
    return (
        <em className={`delta ${pct > 0 ? 'up' : 'down'}`} title="Frente al periodo anterior de la misma duración">
            {pct > 0 ? '↑' : '↓'} {Math.abs(pct)} %
        </em>
    );
}

function Kpi({ label, value, before, format, nota }) {
    return (
        <div className="box kpi">
            <div className="top"><span>{label}</span><Delta now={value} before={before} /></div>
            <strong><CountUp value={value} format={format} /></strong>
            <small>{nota}</small>
        </div>
    );
}

// RF-21..26: tablero con ventas, pedidos, más vendidos, alertas de inventario e informe exportable
export default function DashboardPage() {
    const toast = useToast();
    const [filters, setFilters] = useState({ desde: INICIO_TIENDA, hasta: today(), categoria: 'todas' });
    const [report, setReport] = useState(null);
    const [prev, setPrev] = useState(null);
    const [error, setError] = useState('');

    useEffect(() => {
        let alive = true;
        getDashboard(filters).then(
            (r) => alive && (setReport(r), setError('')),
            (err) => alive && setError(err.message)
        );
        const d1 = new Date(filters.desde);
        const d2 = new Date(filters.hasta);
        const dias = Math.round((d2 - d1) / 86400000) + 1;
        const iso = (d) => d.toISOString().slice(0, 10);
        const fin = new Date(d1);
        fin.setUTCDate(fin.getUTCDate() - 1);
        const inicio = new Date(fin);
        inicio.setUTCDate(inicio.getUTCDate() - (dias - 1));
        getDashboard({ ...filters, desde: iso(inicio), hasta: iso(fin) }).then(
            (r) => alive && setPrev(r),
            () => alive && setPrev(null)
        );
        return () => {
            alive = false;
        };
    }, [filters]);

    function change(e) {
        const next = { ...filters, [e.target.name]: e.target.value };
        if (!next.desde || !next.hasta) return;
        if (next.desde > next.hasta) {
            toast.show('La fecha inicial no puede ser posterior a la final');
            return;
        }
        setFilters(next);
    }

    const catName = filters.categoria === 'todas' ? 'Todas' : categoriaById(filters.categoria).nombre;

    async function toExcel() {
        try {
            await exportExcel(report, filters, catName);
            toast.show('Informe descargado. Ábrelo con Excel.');
        } catch (err) {
            toast.show(err.message);
        }
    }

    const R = report;
    const ticket = (r) => (r && r.pedidosCount ? r.ventas / r.pedidosCount : 0);
    const conteo = Object.fromEntries(ESTADOS.map((e) => [e, 0]));
    R?.pedidos.forEach((o) => {
        if (conteo[o.estado] !== undefined) conteo[o.estado] += 1;
    });

    return (
        <>
            <div className="ahead">
                <div>
                    <h1>Tablero</h1>
                    <p>Del {dateCO(filters.desde)} al {dateCO(filters.hasta)}{filters.categoria !== 'todas' && `, solo ${catName.toLowerCase()}`}.</p>
                </div>
                <div className="acts no-print">
                    <button type="button" className="btn btn-outline btn-sm" onClick={toExcel} disabled={!R}>Exportar Excel</button>
                    <button type="button" className="btn btn-dark btn-sm" onClick={() => window.print()}>Exportar PDF</button>
                </div>
            </div>

            <form className="atool no-print" onSubmit={(e) => e.preventDefault()}>
                <div className="seg" role="group" aria-label="Periodo rápido">
                    {rangos().map(([nombre, desde, hasta]) => (
                        <button
                            key={nombre}
                            type="button"
                            aria-pressed={filters.desde === desde && filters.hasta === hasta}
                            onClick={() => setFilters({ ...filters, desde, hasta })}
                        >
                            {nombre}
                        </button>
                    ))}
                </div>
                <label className="tf">
                    <span>Desde</span>
                    <input className="inp" type="date" name="desde" value={filters.desde} onChange={change} />
                </label>
                <label className="tf">
                    <span>Hasta</span>
                    <input className="inp" type="date" name="hasta" value={filters.hasta} onChange={change} />
                </label>
                <label className="tf">
                    <span>Categoría</span>
                    <select className="sel" name="categoria" value={filters.categoria} onChange={change}>
                        <option value="todas">Todas</option>
                        {CATEGORIAS.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                    </select>
                </label>
            </form>

            {error && <p className="meta" role="alert">{error}</p>}

            {R && (
                <>
                    <div className="kpis">
                        <Kpi label="Ventas" value={R.ventas} before={prev?.ventas} format={(n) => money(Math.round(n))} nota="Suma de los pedidos pagados" />
                        <Kpi label="Pedidos" value={R.pedidosCount} before={prev?.pedidosCount} nota="Con pago aprobado" />
                        <Kpi label="Ticket promedio" value={ticket(R)} before={ticket(prev)} format={(n) => money(Math.round(n))} nota="Lo que gasta un cliente por pedido" />
                        <Kpi label="Unidades vendidas" value={R.unidades} before={prev?.unidades} nota="Productos despachados" />
                    </div>

                    <div className="panels">
                        <div className="box panel">
                            <div className="ph">
                                <div>
                                    <h3>Ventas por mes</h3>
                                    <p className="sub">Pasa el mouse sobre un mes para ver pedidos y ticket promedio.</p>
                                </div>
                            </div>
                            {R.ventas
                                ? <SalesChart meses={R.meses} actual={today().slice(0, 7)} />
                                : <EmptyState style={{ padding: 32 }}>Sin ventas en este periodo.</EmptyState>}
                        </div>

                        <div className="box panel">
                            <div className="ph">
                                <div>
                                    <h3>Estado de los envíos</h3>
                                    <p className="sub">Pedidos del periodo según dónde van.</p>
                                </div>
                                <Link className="linkbtn no-print" to="/admin/pedidos">Gestionar</Link>
                            </div>
                            {R.pedidos.length
                                ? <StatusDonut conteo={conteo} total={R.pedidos.length} />
                                : <EmptyState style={{ padding: 32 }}>No hay pedidos en este periodo.</EmptyState>}
                        </div>
                    </div>

                    <div className="panels">
                        <div className="box panel">
                            <div className="ph">
                                <div>
                                    <h3>Productos más vendidos</h3>
                                    <p className="sub">Por unidades vendidas en el periodo.</p>
                                </div>
                            </div>
                            {R.masVendidos.length
                                ? <TopProducts items={R.masVendidos} />
                                : <EmptyState style={{ padding: 32 }}>Sin ventas en este periodo.</EmptyState>}
                        </div>

                        <div className="box panel">
                            <div className="ph">
                                <div>
                                    <h3>Alertas de inventario</h3>
                                    <p className="sub">Productos activos agotados o con 3 unidades o menos.</p>
                                </div>
                            </div>
                            {R.alertas.length ? (
                                <ul className="stk">
                                    {R.alertas.map((p) => (
                                        <li key={p.id_producto}>
                                            <span className="thumb">{p.imagen && <ProductImage product={p} decorative />}</span>
                                            <div>
                                                <b>{p.nombre}</b>
                                                <span className={`stk-n ${p.stock <= 0 ? 'out' : 'low'}`}>{p.stock <= 0 ? 'Agotado' : `Quedan ${p.stock}`}</span>
                                                <StockMeter stock={p.stock} max={10} />
                                            </div>
                                            <Link className="btn btn-outline btn-sm no-print" to={`/admin/productos?editar=${p.id_producto}`}>Reponer</Link>
                                        </li>
                                    ))}
                                </ul>
                            ) : <p className="meta">Todo el inventario está por encima de 3 unidades.</p>}
                        </div>
                    </div>

                    <div className="box panel" style={{ marginTop: 16 }}>
                        <div className="ph">
                            <div>
                                <h3>Pedidos recientes</h3>
                                <p className="sub">Los últimos del periodo. El informe exportado trae todos.</p>
                            </div>
                            <Link className="linkbtn no-print" to="/admin/pedidos">Ver todos</Link>
                        </div>
                        {R.pedidos.length ? (
                            <table className="tbl">
                                <thead><tr><th>Número</th><th>Fecha</th><th>Cliente</th><th>Envío</th><th className="num">Total</th></tr></thead>
                                <tbody>
                                    {R.pedidos.slice(0, 6).map((o) => (
                                        <tr key={o.numero}>
                                            <td className="first" data-l="Número"><b>{o.numero}</b></td>
                                            <td data-l="Fecha">{dateCO(String(o.fecha).slice(0, 10))}</td>
                                            <td data-l="Cliente">{o.cliente}</td>
                                            <td data-l="Envío"><EstadoChip estado={o.estado} /></td>
                                            <td className="num" data-l="Total">{money(o.total)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        ) : <EmptyState style={{ padding: 32 }}>No hay pedidos en este periodo.</EmptyState>}
                    </div>
                </>
            )}
        </>
    );
}

