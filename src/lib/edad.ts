// =============================================================
// Edad exacta (respetando mes y día) a partir de fecha_nacimiento.
//
// La usan el formulario (validación cruzada del paso 3 con la casilla
// «Soy menor de 18 años») y /api/registro (qué documentos exigir). Las dos
// tienen que dar SIEMPRE el mismo número: por eso es una sola función.
//
// Tiene DOS anclas a mediodía. Ninguna es redundante; no las quites:
//
// 1. El nacimiento se construye como "YYYY-MM-DDT12:00:00". new Date("YYYY-MM-DD")
//    es medianoche UTC, y leída con getters locales (getDate, getMonth...)
//    cae en el día ANTERIOR en México (UTC-6): la alumna "nacía" un día antes.
//
// 2. La referencia ("hoy") se convierte primero al día de calendario de
//    America/Mexico_City y se ancla igual. Esta función corre en dos entornos
//    con zonas distintas (el navegador de la alumna en México y Vercel en
//    UTC) y debe dar el mismo resultado en ambos. Con el instante crudo, desde
//    las 18:00 de México el servidor ya vivía en el día siguiente.
//
// Con las dos fechas como texto de calendario a mediodía local, los getters
// devuelven el mismo día en cualquier zona horaria del entorno.
//
// Bug que lo motivó (diciembre de 2026): la víspera del cumpleaños 18 el
// cliente decía "adulta" y el servidor "menor"; el paso 3 obligaba a subir
// INE, el servidor exigía acta y respondía 400: el registro quedaba bloqueado.
//
// Verificación: node scripts/verificar-edad.mts (corre la misma batería con
// TZ=America/Mexico_City y TZ=UTC y exige resultados idénticos).
// =============================================================

const ZONA_ACADEMIA = 'America/Mexico_City';

// fechaNacimiento: "YYYY-MM-DD" (lo que entrega <input type="date">).
// referencia: el instante de "ahora"; solo importa qué día es en México.
export function calcularEdad(fechaNacimiento: string, referencia: Date): number {
  const nacimiento = new Date(`${fechaNacimiento}T12:00:00`);
  const diaReferencia = referencia.toLocaleDateString('en-CA', { timeZone: ZONA_ACADEMIA });
  const hoy = new Date(`${diaReferencia}T12:00:00`);

  let edad = hoy.getFullYear() - nacimiento.getFullYear();
  const m = hoy.getMonth() - nacimiento.getMonth();
  if (m < 0 || (m === 0 && hoy.getDate() < nacimiento.getDate())) edad--;
  return edad;
}
