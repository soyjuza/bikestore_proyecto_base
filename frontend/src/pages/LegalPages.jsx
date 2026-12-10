import { Link } from 'react-router-dom';
import { Breadcrumbs } from '../components/ui';

const ACTUALIZADA = '10 de diciembre de 2026';
const CORREO = 'privacidad@bikestore.co';

function Legal({ path, title, lead, children }) {
    return (
        <div className="view">
            <section className="wrap pagehead">
                <Breadcrumbs items={[['/', 'Inicio'], [path, title]]} />
                <h1 className="h1">{title}</h1>
                <p className="lead">{lead}</p>
                <p className="fine">Última actualización: {ACTUALIZADA}</p>
            </section>
            <article className="wrap legal">{children}</article>
        </div>
    );
}

// Ley 1581 de 2012 y Decreto 1377 de 2013 (compilado en el Decreto 1074 de 2015)
export function PrivacyPage() {
    return (
        <Legal path="/privacidad" title="Política de tratamiento de datos personales"
            lead="Cómo BikeStore recoge, usa y protege los datos personales de sus clientes, según la Ley 1581 de 2012.">
            <h2>1. Responsable del tratamiento</h2>
            <p>
                BikeStore, tienda en línea de bicicletas y accesorios, desarrollada como proyecto formativo del programa
                Análisis y Desarrollo de Software (ADSO) del SENA. Correo de contacto para temas de datos personales: <b>{CORREO}</b>.
            </p>

            <h2>2. Datos que recogemos</h2>
            <ul>
                <li>Al crear la cuenta: nombre, correo electrónico y contraseña. La contraseña se guarda cifrada y nadie de la tienda puede leerla.</li>
                <li>Al guardar direcciones de envío: departamento, municipio, barrio, dirección, descripción de la vivienda y celular de quien recibe.</li>
                <li>Al comprar: los productos, las cantidades, el valor pagado y los últimos 4 dígitos de la tarjeta. El número completo de la tarjeta no se guarda.</li>
            </ul>
            <p>No pedimos datos sensibles (salud, origen étnico, orientación política o religiosa, datos biométricos) ni datos de menores de edad.</p>

            <h2>3. Para qué usamos los datos</h2>
            <ul>
                <li>Crear y administrar tu cuenta e iniciar sesión.</li>
                <li>Procesar tus pedidos, enviarlos a la dirección que elijas y mostrarte su estado.</li>
                <li>Enviarte correos necesarios para el servicio, como el enlace para recuperar la contraseña.</li>
                <li>Preparar informes de ventas internos, sin publicar datos de clientes.</li>
            </ul>
            <p>No vendemos ni cedemos tus datos a terceros, y no los usamos para publicidad sin tu autorización.</p>

            <h2>4. Tus derechos</h2>
            <p>Como titular de los datos puedes, en cualquier momento y sin costo:</p>
            <ul>
                <li>Conocer, actualizar y rectificar tus datos. Puedes hacerlo tú mismo en <Link to="/cuenta/datos">Mi cuenta</Link>.</li>
                <li>Pedir prueba de la autorización que nos diste.</li>
                <li>Saber qué uso le hemos dado a tus datos.</li>
                <li>Revocar la autorización o pedir que borremos tus datos, siempre que no exista un deber legal de conservarlos (por ejemplo, el registro de una compra).</li>
                <li>Presentar quejas ante la Superintendencia de Industria y Comercio (SIC) después de haber consultado a la tienda.</li>
            </ul>

            <h2>5. Consultas y reclamos</h2>
            <p>
                Escríbenos a <b>{CORREO}</b> con tu nombre, el correo de tu cuenta y lo que solicitas.
                Las consultas se responden en máximo 10 días hábiles y los reclamos en máximo 15 días hábiles, como lo indica la Ley 1581 de 2012.
            </p>

            <h2>6. Seguridad</h2>
            <p>
                Las contraseñas se cifran con bcrypt, la sesión usa un token con vencimiento, cada cliente solo puede ver sus propios pedidos y direcciones,
                y el acceso al panel de administración está limitado a los administradores.
            </p>

            <h2>7. Autorización</h2>
            <p>
                Al marcar la casilla de aceptación en el formulario de registro autorizas a BikeStore a tratar tus datos para los fines descritos en esta política.
                Sin esa autorización no es posible crear la cuenta.
            </p>

            <h2>8. Vigencia</h2>
            <p>
                Esta política rige desde la fecha de actualización indicada arriba. Los datos se conservan mientras la cuenta esté activa y durante el tiempo que exijan las normas sobre registros de compras.
                Si la política cambia, lo publicaremos en esta misma página.
            </p>
            <p className="fine">Ver también: <Link to="/terminos">Términos y condiciones</Link>.</p>
        </Legal>
    );
}

// Ley 1480 de 2011 (Estatuto del Consumidor) y Ley 527 de 1999 (comercio electrónico)
export function TermsPage() {
    return (
        <Legal path="/terminos" title="Términos y condiciones"
            lead="Las reglas para usar la tienda y comprar en BikeStore. Al crear tu cuenta aceptas estos términos.">
            <h2>1. Sobre la tienda</h2>
            <p>
                BikeStore es una tienda en línea de bicicletas y accesorios, desarrollada como proyecto formativo del programa ADSO del SENA.
                <b> Los pagos son simulados</b>: no se hace ningún cobro real a tarjetas ni cuentas.
            </p>

            <h2>2. Cuenta de usuario</h2>
            <ul>
                <li>Para comprar necesitas una cuenta con datos verdaderos y un correo al que tengas acceso.</li>
                <li>Debes ser mayor de edad o comprar con autorización de tu representante legal.</li>
                <li>Eres responsable de guardar tu contraseña. Si crees que alguien más la conoce, cámbiala desde Mi cuenta.</li>
                <li>La tienda puede desactivar cuentas que se usen para fraudes o para afectar el servicio.</li>
            </ul>

            <h2>3. Productos y precios</h2>
            <ul>
                <li>Los precios están en pesos colombianos.</li>
                <li>Las fotos son ilustrativas. La descripción de cada producto indica sus características.</li>
                <li>Las compras dependen de las existencias. Si un producto se agota mientras está en tu carrito, te avisamos al pagar y no se hace el cobro.</li>
                <li>El precio que pagas es el que aparece al momento de la compra y queda guardado en tu pedido.</li>
            </ul>

            <h2>4. Pedidos y envío</h2>
            <ul>
                <li>Al pagar, el pedido recibe un número único y lo puedes seguir en Mi cuenta: Pagado, En preparación, Enviado y Entregado.</li>
                <li>Los envíos se hacen a direcciones dentro de Colombia.</li>
                <li>Puedes cambiar la dirección de envío mientras el pedido esté en estado Pagado.</li>
            </ul>

            <h2>5. Derecho de retracto y garantía</h2>
            <p>
                Según el artículo 47 de la Ley 1480 de 2011, en las compras en línea puedes retractarte dentro de los 5 días hábiles siguientes a la entrega,
                devolviendo el producto en el mismo estado en que lo recibiste. El dinero se devuelve en máximo 30 días calendario.
                Los productos tienen la garantía legal que establece el Estatuto del Consumidor.
            </p>

            <h2>6. Uso adecuado</h2>
            <p>
                No está permitido intentar entrar a cuentas ajenas, alterar el funcionamiento de la tienda ni usarla para actividades ilegales.
                El contenido de la tienda (textos, diseño y marca) es de BikeStore. Las fotos de productos tienen sus propias licencias, indicadas en <Link to="/creditos">Créditos de las fotos</Link>.
            </p>

            <h2>7. Datos personales</h2>
            <p>
                El tratamiento de tus datos se rige por la <Link to="/privacidad">Política de tratamiento de datos personales</Link>.
            </p>

            <h2>8. Cambios y contacto</h2>
            <p>
                Podemos actualizar estos términos. Los cambios se publican en esta página con su fecha y no afectan los pedidos ya pagados.
                Para dudas escríbenos a <b>{CORREO}</b>. Estos términos se rigen por las leyes de Colombia.
            </p>
        </Legal>
    );
}
