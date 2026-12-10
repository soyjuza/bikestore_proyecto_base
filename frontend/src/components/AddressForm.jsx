import { Field } from './ui';
import { TIPOS_VIA, UBICACIONES, departamento } from '../utils/direccion';

function Select({ id, label, invalid, children, ...props }) {
    return (
        <div className="field">
            <label htmlFor={id}>{label}</label>
            <select className="sel" id={id} aria-invalid={invalid ? 'true' : undefined} {...props}>{children}</select>
        </div>
    );
}

/* Dirección por partes: departamento y municipio de la lista del DANE, barrio,
   la nomenclatura (Calle 30 # 28-14) y la descripción de la vivienda.
   El formulario lo controla la página que lo usa (pago o Mi cuenta). */
export default function AddressForm({ value, onChange, invalid = [], idPrefix = 'd' }) {
    const set = (name, v) => onChange({ ...value, [name]: v });
    const change = (e) => set(e.target.name, e.target.value);
    const bad = (name) => invalid.includes(name);
    const municipios = departamento(value.id_departamento)?.municipios || [];
    const f = (name, label, props = {}, hint) => (
        <Field id={`${idPrefix}-${name}`} name={name} label={label} value={value[name]} onChange={change} invalid={bad(name)} hint={hint} {...props} />
    );

    return (
        <>
            <div className="two">
                <Select id={`${idPrefix}-depto`} name="id_departamento" label="Departamento" value={value.id_departamento} invalid={bad('id_departamento')}
                    onChange={(e) => onChange({ ...value, id_departamento: e.target.value, id_municipio: '' })}>
                    <option value="">Elija el departamento</option>
                    {UBICACIONES.map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}
                </Select>
                <Select id={`${idPrefix}-muni`} name="id_municipio" label="Municipio o ciudad" value={value.id_municipio} invalid={bad('id_municipio')}
                    disabled={!value.id_departamento} onChange={change}>
                    <option value="">{value.id_departamento ? 'Elija el municipio' : 'Primero elija el departamento'}</option>
                    {municipios.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
                </Select>
            </div>
            {f('barrio', 'Barrio', { autoComplete: 'off', maxLength: 60, placeholder: 'Zamorano' })}
            <div className="field">
                <span className="legend" id={`${idPrefix}-via-l`}>Dirección</span>
                <div className="vrow" role="group" aria-labelledby={`${idPrefix}-via-l`}>
                    <select className="sel" name="tipo_via" aria-label="Tipo de vía" value={value.tipo_via} onChange={change}>
                        {TIPOS_VIA.map((t) => <option key={t}>{t}</option>)}
                    </select>
                    <input className="inp" name="numero_via" aria-label="Número de la vía" placeholder="30" maxLength={15}
                        value={value.numero_via} onChange={change} aria-invalid={bad('numero_via') ? 'true' : undefined} />
                    <span aria-hidden="true">#</span>
                    <input className="inp" name="numero_cruce" aria-label="Número de la vía que cruza" placeholder="28" maxLength={15}
                        value={value.numero_cruce} onChange={change} aria-invalid={bad('numero_cruce') ? 'true' : undefined} />
                    <span aria-hidden="true">-</span>
                    <input className="inp" name="numero_placa" aria-label="Número de la placa" placeholder="14" maxLength={4}
                        value={value.numero_placa} onChange={change} aria-invalid={bad('numero_placa') ? 'true' : undefined} />
                </div>
                <p className="hint">Como aparece en la placa de la casa, por ejemplo Calle 30 # 28-14 o Carrera 5A Bis # 12 Sur-3</p>
            </div>
            {f('complemento', 'Apartamento, torre o interior (opcional)', { autoComplete: 'off', maxLength: 40, placeholder: 'Apto 201, Torre 3' })}
            {f('descripcion', 'Descripción de la vivienda (opcional)', { autoComplete: 'off', maxLength: 100, placeholder: 'Casa de dos pisos con reja negra' },
                'Ayuda al mensajero a encontrar la casa')}
            {f('telefono', 'Celular de quien recibe', { type: 'tel', soloDigitos: true, autoComplete: 'tel', placeholder: '3001234567', maxLength: 10 })}
        </>
    );
}
