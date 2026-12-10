// Gráficos del panel del administrador. Son HTML/SVG con transiciones de CSS, sin librerías.
// Si el sistema tiene «reducir movimiento», todo aparece de una vez sin animar.
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { money } from '../../utils/format';
import { ProductImage } from '../ui';

const reduceMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// $38,5 M · $850 mil · $900
export function moneyShort(n) {
    const v = Number(n) || 0;
    if (v >= 1e6) return `$${(v / 1e6).toLocaleString('es-CO', { maximumFractionDigits: v >= 1e8 ? 0 : 1 })} M`;
    if (v >= 1e3) return `$${Math.round(v / 1e3).toLocaleString('es-CO')} mil`;
    return money(v);
}

// Número que sube contando hasta su valor cada vez que cambia
export function useCountUp(value, duration = 900) {
    const [shown, setShown] = useState(reduceMotion() ? value : 0);
    const from = useRef(0);
    useEffect(() => {
        if (reduceMotion()) {
            setShown(value);
            return undefined;
        }
        const start = performance.now();
        const a = from.current;
        let raf;
        const step = (t) => {
            const k = Math.min(1, (t - start) / duration);
            const e = 1 - (1 - k) ** 3;
            setShown(a + (value - a) * e);
            if (k < 1) raf = requestAnimationFrame(step);
            else from.current = value;
        };
        raf = requestAnimationFrame(step);
        return () => {
            cancelAnimationFrame(raf);
            from.current = value;
        };
    }, [value, duration]);
    return shown;
}

export function CountUp({ value, format = (n) => Math.round(n).toLocaleString('es-CO') }) {
    const n = useCountUp(value);
    return <>{format(n)}</>;
}

// Se pone en true un instante después de montar o de cambiar `key`, para que las transiciones arranquen desde cero
function useGrow(key) {
    const [on, setOn] = useState(false);
    useEffect(() => {
        if (reduceMotion()) {
            setOn(true);
            return undefined;
        }
        setOn(false);
        let r2;
        const r1 = requestAnimationFrame(() => {
            r2 = requestAnimationFrame(() => setOn(true));
        });
        return () => {
            cancelAnimationFrame(r1);
            cancelAnimationFrame(r2);
        };
    }, [key]);
    return on;
}

// Tope "redondo" para la escala: 38,5 M -> 40 M
function niceMax(v) {
    if (v <= 0) return 1;
    const p = 10 ** Math.floor(Math.log10(v));
    const n = v / p;
    const m = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
    return m * p;
}

/* Ventas por mes: barras que crecen desde abajo, valor encima de cada una,
   escala a la izquierda y detalle del mes al pasar el mouse o con el teclado. */
export function SalesChart({ meses, actual }) {
    const firma = meses.map((m) => `${m.mes}:${m.valor}`).join('|');
    const on = useGrow(firma);
    const [hover, setHover] = useState(null);
    const top = niceMax(Math.max(...meses.map((m) => m.valor), 0));
    const ticks = [top, top / 2, 0];

    return (
        <div className="sc">
            <div className="sc-y" aria-hidden="true">
                {ticks.map((t) => <span key={t}>{moneyShort(t)}</span>)}
            </div>
            <div className="sc-plot">
                <div className="sc-grid" aria-hidden="true"><i /><i /><i /></div>
                <ol className={`sc-bars${hover !== null ? ' dim' : ''}`} style={{ '--n': meses.length }}>
                    {meses.map((m, i) => {
                        const h = (m.valor / top) * 100;
                        const ticket = m.pedidos ? m.valor / m.pedidos : 0;
                        return (
                            <li
                                key={m.mes}
                                className={`${m.mes === actual ? 'now' : ''}${hover === i ? ' hov' : ''}`}
                                tabIndex={0}
                                onMouseEnter={() => setHover(i)}
                                onMouseLeave={() => setHover(null)}
                                onFocus={() => setHover(i)}
                                onBlur={() => setHover(null)}
                                aria-label={`${m.etiqueta}: ${money(m.valor)} en ${m.pedidos || 0} pedidos`}
                            >
                                <div className="sc-col">
                                    <span className="sc-val" style={{ bottom: on ? `${h}%` : '0%', opacity: on ? 1 : 0, transitionDelay: `${i * 70}ms` }}>
                                        {m.valor ? moneyShort(m.valor) : ''}
                                    </span>
                                    <i style={{ height: on ? `${Math.max(h, m.valor ? 1.5 : 0)}%` : '0%', transitionDelay: `${i * 70}ms` }} />
                                    {hover === i && (
                                        <div className="sc-tip" role="presentation" style={{ bottom: `calc(${h}% + 34px)` }}>
                                            <b>{m.etiqueta}</b>
                                            <span>Ventas <em>{money(m.valor)}</em></span>
                                            <span>Pedidos <em>{m.pedidos || 0}</em></span>
                                            <span>Ticket promedio <em>{ticket ? money(Math.round(ticket)) : '—'}</em></span>
                                        </div>
                                    )}
                                </div>
                                <span className="sc-x">{m.etiqueta}</span>
                            </li>
                        );
                    })}
                </ol>
            </div>
        </div>
    );
}

/* Productos más vendidos: puesto, foto y barra que se llena una por una */
export function TopProducts({ items }) {
    const firma = items.map((t) => `${t.nombre}:${t.cantidad}`).join('|');
    const on = useGrow(firma);
    const max = Math.max(1, ...items.map((t) => t.cantidad));
    return (
        <ol className="rank">
            {items.map((t, i) => (
                <li key={t.nombre} style={{ '--d': `${i * 90}ms` }} className={on ? 'on' : ''}>
                    <span className="rank-n">{i + 1}</span>
                    <span className="thumb rank-img">{t.imagen && <ProductImage product={t} decorative />}</span>
                    <div className="rank-body">
                        <div className="rank-top">
                            <b>{t.nombre}</b>
                            <span>{t.cantidad} u. · {moneyShort(t.valor)}</span>
                        </div>
                        <span className="rank-tr"><i style={{ width: on ? `${(t.cantidad / max) * 100}%` : '0%' }} /></span>
                    </div>
                </li>
            ))}
        </ol>
    );
}

/* Pedidos por estado del envío: dona que se dibuja por tramos, con el total contando en el centro */
export const COLOR_ESTADO = {
    Pagado: 'var(--accent)',
    'En preparación': 'var(--amber)',
    Enviado: 'var(--blue)',
    Entregado: 'var(--green)'
};

export function StatusDonut({ conteo, total }) {
    const firma = Object.values(conteo).join('|');
    const on = useGrow(firma);
    const r = 54;
    const C = 2 * Math.PI * r;
    let acum = 0;
    const tramos = Object.entries(conteo).map(([estado, n], i) => {
        const largo = total ? (n / total) * C : 0;
        const seg = { estado, n, largo, inicio: acum, i };
        acum += largo;
        return seg;
    });

    return (
        <div className="donut">
            <div className="donut-fig">
                <svg viewBox="0 0 140 140" aria-hidden="true">
                    <circle cx="70" cy="70" r={r} className="donut-bg" />
                    {tramos.map((s) => (
                        <circle
                            key={s.estado}
                            cx="70"
                            cy="70"
                            r={r}
                            className="donut-seg"
                            stroke={COLOR_ESTADO[s.estado]}
                            strokeDasharray={`${on ? Math.max(0, s.largo - (s.largo > 4 ? 2 : 0)) : 0} ${C}`}
                            strokeDashoffset={-s.inicio}
                            style={{ transitionDelay: `${s.i * 160}ms` }}
                        />
                    ))}
                </svg>
                <div className="donut-mid">
                    <strong><CountUp value={total} /></strong>
                    <small>pedidos</small>
                </div>
            </div>
            <ul className="donut-leg">
                {tramos.map((s) => (
                    <li key={s.estado}>
                        <Link to={`/admin/pedidos?estado=${encodeURIComponent(s.estado)}`}>
                            <i style={{ background: COLOR_ESTADO[s.estado] }} />
                            <span>{s.estado === 'Pagado' ? 'Por preparar' : s.estado}</span>
                            <b>{s.n}</b>
                        </Link>
                    </li>
                ))}
            </ul>
        </div>
    );
}

// Barrita de nivel de existencias (alertas e inventario)
export function StockMeter({ stock, max = 10 }) {
    const on = useGrow(stock);
    const pct = Math.min(100, (stock / max) * 100);
    const tono = stock <= 0 ? 'out' : stock <= 3 ? 'low' : 'ok';
    return (
        <span className={`meter ${tono}`} aria-hidden="true">
            <i style={{ width: on ? `${Math.max(pct, stock > 0 ? 6 : 0)}%` : '0%' }} />
        </span>
    );
}

// Etiqueta de color con el estado del envío
export function EstadoChip({ estado }) {
    return (
        <span className="estado" style={{ '--c': COLOR_ESTADO[estado] || 'var(--muted)' }}>
            {estado === 'Pagado' ? 'Por preparar' : estado}
        </span>
    );
}
