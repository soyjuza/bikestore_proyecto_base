// Algoritmo de Luhn: el último dígito de una tarjeta es de control y se calcula con los demás.
// De derecha a izquierda se duplica un dígito sí y otro no (si pasa de 9 se le resta 9),
// se suma todo y el total tiene que terminar en 0. Así se detecta un dígito mal escrito
// o dos dígitos cambiados de lugar antes de mandar el pago.
export function pasaLuhn(numero) {
    let suma = 0;
    for (let i = 0; i < numero.length; i++) {
        let digito = Number(numero[numero.length - 1 - i]);
        if (i % 2 === 1) {
            digito *= 2;
            if (digito > 9) digito -= 9;
        }
        suma += digito;
    }
    return suma % 10 === 0;
}

export const MAX_DIGITOS = 19;

// '4111111111111111' -> '4111 1111 1111 1111', como viene impreso en la tarjeta
export function formatearTarjeta(texto) {
    return texto.replace(/\D/g, '').slice(0, MAX_DIGITOS).replace(/(\d{4})(?=\d)/g, '$1 ');
}
