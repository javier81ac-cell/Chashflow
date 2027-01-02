export const CATS_GASTO = [
  'Alimentación', 'Transporte', 'Vivienda', 'Salud',
  'Educación', 'Entretenimiento', 'Ropa', 'Servicios',
  'Ahorros / inversión', 'Otros gastos',
]

export const CATS_INGRESO = [
  'Sueldo', 'Freelance', 'Inversiones', 'Otros ingresos',
]

// Colores planos (no var() CSS): estos valores los consume Chart.js, que dibuja en un
// <canvas> y no puede resolver custom properties de CSS — necesita el hex/rgba literal.
export const CAT_COLORS = {
  'Alimentación':       '#4fa8f5',
  'Transporte':         '#2bd99f',
  'Vivienda':           '#f08a5a',
  'Salud':              '#f06ea0',
  'Educación':          '#9b93f0',
  'Entretenimiento':    '#e0a23d',
  'Ropa':               '#8b7ff0',
  'Servicios':          '#2ea88a',
  'Ahorros / inversión':'#2dd4bf',
  'Otros gastos':       '#9ca3d4',
  'Sueldo':             '#52c98a',
  'Freelance':          '#6fcf4a',
  'Inversiones':        '#5dcaa5',
  'Otros ingresos':     '#9fe1cb',
}

// Paleta plana para ejes, grillas y líneas de Chart.js (mismos tonos que index.css,
// pero como valores literales porque el canvas no entiende var(--x)).
export const CHART_COLORS = {
  muted:   '#9a9fcc',
  grid:    'rgba(148,163,255,.14)',
  text:    '#ede9f2',
  red:     '#f05c5c',
  green:   '#52c98a',
  accent:  '#2dd4bf',
  amber:   '#f0b340',
  surface: '#151829',
}

export const MES_NOMBRES = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic']

export function fmtNum(n) {
  return Math.round(Number(n)).toLocaleString('es-AR')
}

export function mesLabel(m) {
  const [y, mo] = m.split('-')
  return MES_NOMBRES[parseInt(mo) - 1] + ' ' + y
}

export function getMeses(datos) {
  return [...new Set(datos.map(d => d.fecha.slice(0, 7)))].sort()
}

export function today() {
  return new Date().toISOString().slice(0, 10)
}

// Formatea cualquier fecha (ISO 'yyyy-MM-dd' u otro formato que llegue del backend)
// como 'DD-MM-YYYY' para mostrar en pantalla. El dato se sigue guardando/ordenando
// internamente en ISO — esto es solo para visualización.
export function fmtFecha(fecha) {
  const d = parseFechaFlexible(fecha)
  if (isNaN(d.getTime())) return String(fecha || '')
  const pad = n => String(n).padStart(2, '0')
  return `${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()}`
}

// Convierte cualquier string de fecha (ISO 'yyyy-MM-dd', o el formato largo que da
// String(objetoDate) en Apps Script si algo quedó mal guardado) a un Date real.
// Nunca devuelve Invalid Date: si no puede parsear nada, cae en la fecha de hoy.
export function parseFechaFlexible(fecha) {
  if (!fecha) return new Date(NaN)
  const esIso = /^\d{4}-\d{2}-\d{2}$/.test(String(fecha).trim())
  const d = esIso ? new Date(fecha + 'T00:00:00') : new Date(fecha)
  return d
}

// Versión "para mostrar": siempre devuelve 'yyyy-MM-dd' prolijo, sea cual sea el
// formato que vino del backend (evita que se vea "Wed Jul 08" en la tabla).
export function normalizarFechaDisplay(fecha) {
  const d = parseFechaFlexible(fecha)
  if (isNaN(d.getTime())) return String(fecha || '')
  const pad = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
