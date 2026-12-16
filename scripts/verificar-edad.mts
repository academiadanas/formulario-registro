// =============================================================
// Verificación de calcularEdad (src/lib/edad.ts) en dos zonas horarias
//
// calcularEdad corre en dos entornos: el navegador de la alumna (México) para
// la validación cruzada del paso 3, y /api/registro en Vercel (UTC) para
// decidir qué documentos exigir. Si dan números distintos, la alumna queda
// bloqueada: es lo que pasaba la víspera del cumpleaños 18 (ver la cabecera
// de src/lib/edad.ts).
//
// Este script importa la función REAL (no una copia), arma una batería de
// casos y la corre dos veces, en dos procesos hijos: uno con
// TZ=America/Mexico_City (simula el navegador) y otro con TZ=UTC (simula
// Vercel). Cada hijo comprueba que la zona se le aplicó de verdad. Pasa solo
// si, caso por caso, las dos corridas dan el mismo número y es el esperado.
//
// Ejecutar:
//   node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/verificar-edad.mts
//
// Sale con 1 si algún caso falla. No toca la base ni la red.
//
// ATENCIÓN: scripts/ está excluido del type-check en tsconfig.json. Node
// solo borra los tipos, no los comprueba. Tras editar, ejecuta el script a
// mano.
// =============================================================

import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { calcularEdad } from '../src/lib/edad.ts';

const ZONA_MEXICO = 'America/Mexico_City';
const ZONAS = [
  { tz: ZONA_MEXICO, rol: 'navegador (México)', offsetEsperadoMin: 360 },
  { tz: 'UTC', rol: 'servidor (Vercel)', offsetEsperadoMin: 0 },
] as const;

interface Caso {
  grupo: string;
  descripcion: string;
  nacimiento: string; // YYYY-MM-DD, como lo entrega <input type="date">
  ahora: string; // instante con desfase explícito: no depende de la TZ del proceso
  esperado: number;
  vispera18?: boolean; // entra en la demostración del escenario de bloqueo
}

interface ResultadoHijo {
  zonaResuelta: string;
  offsetMin: number;
  edades: number[];
}

// -------------------------------------------------------------
// Proceso hijo: evalúa la batería en su zona y devuelve JSON.
// -------------------------------------------------------------
if (process.argv.includes('--hijo')) {
  const casos: Caso[] = JSON.parse(process.env.CASOS_EDAD ?? '[]');
  const resultado: ResultadoHijo = {
    zonaResuelta: Intl.DateTimeFormat().resolvedOptions().timeZone,
    // Desfase local de un día de diciembre, para probar que TZ se aplicó.
    offsetMin: new Date('2026-12-15T12:00:00Z').getTimezoneOffset(),
    edades: casos.map((c) => calcularEdad(c.nacimiento, new Date(c.ahora))),
  };
  process.stdout.write(JSON.stringify(resultado));
  process.exit(0);
}

// -------------------------------------------------------------
// Proceso padre: arma la batería, lanza los dos hijos y compara.
// -------------------------------------------------------------

// Instantes escritos en hora de México (UTC-6, sin horario de verano desde
// 2022) con el desfase explícito.
const mx = (fecha: string, hora: string): string => `${fecha}T${hora}:00-06:00`;

// Caso con el "hoy" real: nacimiento tal que mañana (en México) cumple 18.
function casoHoyReal(): Caso {
  const ahora = new Date();
  const hoyMx = ahora.toLocaleDateString('en-CA', { timeZone: ZONA_MEXICO });
  const [a, m, d] = hoyMx.split('-').map(Number);
  const nacimiento = new Date(Date.UTC(a - 18, m - 1, d + 1)).toISOString().slice(0, 10);
  return {
    grupo: 'a',
    descripcion: `víspera del 18, con el "ahora" real (hoy en México: ${hoyMx})`,
    nacimiento,
    ahora: ahora.toISOString(),
    esperado: 17,
    vispera18: true,
  };
}

const CASOS: Caso[] = [
  // a) Víspera del cumpleaños 18 (cumple el 2026-12-16).
  { grupo: 'a', descripcion: 'víspera del 18, 00:01 México', nacimiento: '2008-12-16', ahora: mx('2026-12-15', '00:01'), esperado: 17, vispera18: true },
  { grupo: 'a', descripcion: 'víspera del 18, 10:00 México', nacimiento: '2008-12-16', ahora: mx('2026-12-15', '10:00'), esperado: 17, vispera18: true },
  { grupo: 'a', descripcion: 'víspera del 18, 17:59 México', nacimiento: '2008-12-16', ahora: mx('2026-12-15', '17:59'), esperado: 17, vispera18: true },
  { grupo: 'a', descripcion: 'víspera del 18, 18:00 México (ya es día 16 en UTC)', nacimiento: '2008-12-16', ahora: mx('2026-12-15', '18:00'), esperado: 17, vispera18: true },
  { grupo: 'a', descripcion: 'víspera del 18, 23:59 México', nacimiento: '2008-12-16', ahora: mx('2026-12-15', '23:59'), esperado: 17, vispera18: true },
  casoHoyReal(),

  // b) Día exacto del cumpleaños 18.
  { grupo: 'b', descripcion: 'cumpleaños 18, 00:00 México', nacimiento: '2008-12-16', ahora: mx('2026-12-16', '00:00'), esperado: 18 },
  { grupo: 'b', descripcion: 'cumpleaños 18, 12:00 México', nacimiento: '2008-12-16', ahora: mx('2026-12-16', '12:00'), esperado: 18 },
  { grupo: 'b', descripcion: 'cumpleaños 18, 23:59 México', nacimiento: '2008-12-16', ahora: mx('2026-12-16', '23:59'), esperado: 18 },

  // c) Día después del cumpleaños 18.
  { grupo: 'c', descripcion: 'día después del 18, 10:00 México', nacimiento: '2008-12-16', ahora: mx('2026-12-17', '10:00'), esperado: 18 },

  // d) Cumpleaños el 1 de enero, evaluado el 31 de diciembre (y al día siguiente).
  { grupo: 'd', descripcion: '1 ene, evaluado 31 dic 10:00 México', nacimiento: '2009-01-01', ahora: mx('2026-12-31', '10:00'), esperado: 17 },
  { grupo: 'd', descripcion: '1 ene, evaluado 31 dic 19:00 México (ya es 2027 en UTC)', nacimiento: '2009-01-01', ahora: mx('2026-12-31', '19:00'), esperado: 17 },
  { grupo: 'd', descripcion: '1 ene, evaluado 1 ene 00:30 México', nacimiento: '2009-01-01', ahora: mx('2027-01-01', '00:30'), esperado: 18 },

  // e) Cumpleaños el 29 de febrero. En año no bisiesto la edad sube el 1 de marzo.
  { grupo: 'e', descripcion: '29 feb, evaluado 28 feb 2026 12:00 México', nacimiento: '2008-02-29', ahora: mx('2026-02-28', '12:00'), esperado: 17 },
  { grupo: 'e', descripcion: '29 feb, evaluado 28 feb 2026 19:00 México (ya es 1 mar en UTC)', nacimiento: '2008-02-29', ahora: mx('2026-02-28', '19:00'), esperado: 17 },
  { grupo: 'e', descripcion: '29 feb, evaluado 1 mar 2026 12:00 México', nacimiento: '2008-02-29', ahora: mx('2026-03-01', '12:00'), esperado: 18 },
  { grupo: 'e', descripcion: '29 feb, evaluado 28 feb 2028 12:00 México (bisiesto)', nacimiento: '2008-02-29', ahora: mx('2028-02-28', '12:00'), esperado: 19 },
  { grupo: 'e', descripcion: '29 feb, evaluado 29 feb 2028 12:00 México (bisiesto)', nacimiento: '2008-02-29', ahora: mx('2028-02-29', '12:00'), esperado: 20 },

  // f) Claramente adulta y claramente menor.
  { grupo: 'f', descripcion: 'adulta de 30 años', nacimiento: '1996-06-15', ahora: mx('2026-12-15', '10:00'), esperado: 30 },
  { grupo: 'f', descripcion: 'menor de 15 años', nacimiento: '2011-06-15', ahora: mx('2026-12-15', '10:00'), esperado: 15 },
];

function correrEnZona(tz: string): ResultadoHijo {
  const r = spawnSync(
    process.execPath,
    [...process.execArgv, fileURLToPath(import.meta.url), '--hijo'],
    { env: { ...process.env, TZ: tz, CASOS_EDAD: JSON.stringify(CASOS) }, encoding: 'utf8' },
  );
  if (r.status !== 0) {
    throw new Error(`El proceso con TZ=${tz} falló (código ${r.status}):\n${r.stderr}`);
  }
  return JSON.parse(r.stdout) as ResultadoHijo;
}

const resultados = ZONAS.map((z) => ({ ...z, ...correrEnZona(z.tz) }));
let fallas = 0;

for (const z of resultados) {
  console.log(`\n=== TZ=${z.tz} — ${z.rol} ===`);
  console.log(`zona resuelta por Intl: ${z.zonaResuelta} | desfase local en diciembre: ${z.offsetMin} min`);
  if (z.offsetMin !== z.offsetEsperadoMin) {
    console.log(`  FALLA: se esperaba un desfase de ${z.offsetEsperadoMin} min; TZ no se aplicó y la prueba no vale.`);
    fallas++;
  }
  CASOS.forEach((c, i) => {
    const edad = z.edades[i];
    const ok = edad === c.esperado;
    if (!ok) fallas++;
    console.log(
      `  ${ok ? 'ok   ' : 'FALLA'} ${c.grupo}) ${c.descripcion.padEnd(62)} nac. ${c.nacimiento} -> ${edad} (esperado ${c.esperado})`,
    );
  });
}

const [navegador, servidor] = resultados;

console.log('\n=== Comparación caso por caso: navegador vs servidor ===');
CASOS.forEach((c, i) => {
  const igual = navegador.edades[i] === servidor.edades[i];
  if (!igual) fallas++;
  console.log(
    `  ${igual ? 'iguales  ' : 'DISTINTOS'} ${c.grupo}) ${c.descripcion.padEnd(62)} México=${navegador.edades[i]}  UTC=${servidor.edades[i]}`,
  );
});

// Escenario de bloqueo. Mismo umbral que los dos llamadores:
//   paso 3:   (calcularEdad(fechaNacimiento, new Date()) < 18) !== menorEdad
//   servidor: const esMenor = calcularEdad(registroData.fecha_nacimiento, new Date()) < 18;
console.log('\n=== Escenario de bloqueo: víspera del cumpleaños 18 ===');
CASOS.forEach((c, i) => {
  if (!c.vispera18) return;
  const menorPaso3 = navegador.edades[i] < 18;
  const menorServidor = servidor.edades[i] < 18;
  const coinciden = menorPaso3 === menorServidor;
  if (!coinciden) fallas++;
  console.log(`  ${c.descripcion}`);
  console.log(
    `    paso 3 (TZ=${navegador.tz}):  menor=${menorPaso3} -> exige la casilla «Soy menor de 18 años» ${menorPaso3 ? 'ACTIVADA' : 'desactivada'}`,
  );
  console.log(
    `    servidor (TZ=${servidor.tz}):              esMenor=${menorServidor} -> exige ${menorServidor ? 'acta + comprobante' : 'INE frente y reverso + comprobante'}`,
  );
  console.log(`    ${coinciden ? 'COINCIDEN: la alumna puede registrarse' : 'NO COINCIDEN: registro bloqueado con 400'}`);
});

if (fallas > 0) {
  console.log(`\nRESULTADO: ${fallas} falla(s).`);
  process.exit(1);
}
console.log(`\nRESULTADO: ${CASOS.length} casos, mismo resultado en ${ZONAS.map((z) => z.tz).join(' y ')}, todos los esperados.`);
