import React, { useState, useRef } from 'react'
import { Card, Btn, Spinner, Field, Input, Select } from './UI'
import { CATS_GASTO, CATS_INGRESO, today, normalizarFechaDisplay } from '../lib/constants'

const ESTADOS = { IDLE: 'idle', SCANNING: 'scanning', RESULTADO: 'resultado', GUARDANDO: 'guardando' }

function comprimirImagen(dataUrl, maxWidth = 1600) {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => {
      const canvas = document.createElement('canvas')
      let width = img.width, height = img.height
      if (width > maxWidth) { height = Math.round(height * maxWidth / width); width = maxWidth }
      canvas.width = width; canvas.height = height
      canvas.getContext('2d').drawImage(img, 0, 0, width, height)
      resolve(canvas.toDataURL('image/jpeg', 0.85))
    }
    img.src = dataUrl
  })
}

// Un movimiento existente "coincide" con uno precargado si tiene la misma fecha y el mismo importe.
// Las fechas guardadas a veces vuelven del backend en formatos distintos (viejo bug de
// autoconversión de Sheets), así que se normalizan ambas antes de comparar; el importe se
// compara con una tolerancia chica para evitar falsos negativos por redondeo de punto flotante.
// Se llama solo a pedido (botón "Comparar contra la base"), nunca automáticamente, y ya recibe
// el subconjunto de datos ya filtrado al mes actual (ver compararContraBase).
function buscarCoincidencias(m, datos) {
  const importe = parseFloat(m.importe)
  const fecha = normalizarFechaDisplay(m.fecha)
  if (!m.fecha || isNaN(importe) || !fecha) return []
  return datos.filter(d => normalizarFechaDisplay(d.fecha) === fecha && Math.abs(Number(d.importe) - importe) < 0.01)
}

export default function ScanTicket({ onAgregar, datos = [] }) {
  const [estado, setEstado]         = useState(ESTADOS.IDLE)
  const [preview, setPreview]       = useState(null)
  const [movimientos, setMovimientos] = useState([])
  const [seleccionados, setSeleccionados] = useState({})
  const [error, setError]           = useState('')
  const [ok, setOk]                 = useState(false)
  const [guardando, setGuardando]   = useState(false)
  const [fechaMasiva, setFechaMasiva] = useState('')
  const [prefijo, setPrefijo]         = useState('')
  const [origen, setOrigen]           = useState('scan') // 'scan' | 'import' — solo cambia el texto del encabezado
  const [comparado, setComparado]             = useState(false)
  const [coincidenciasManual, setCoincidenciasManual] = useState([])
  const inputRef = useRef()
  const inputJsonRef = useRef()

  function handleImagen(e) {
    const file = e.target.files[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = async (ev) => {
      setPreview(ev.target.result)
      setError(''); setOk(false)
      setOrigen('scan')
      await escanear(ev.target.result)
    }
    reader.readAsDataURL(file)
  }

  // Ejemplo de referencia para que Javier arme su propio archivo de importación.
  // Sin "id": lo genera la app al guardar (handleGuardar), igual que al escanear.
  const EJEMPLO_JSON = [
    { fecha: '2027-01-02', tipo: 'gasto',   cat: 'Alimentación', importe: 5000,   desc: 'Verdulería' },
    { fecha: '2027-01-02', tipo: 'ingreso', cat: 'Sueldo',       importe: 350000, desc: 'Haberes' },
  ]

  function copiarEjemplo() {
    navigator.clipboard.writeText(JSON.stringify(EJEMPLO_JSON, null, 2))
      .then(() => { setOk('ejemplo'); setTimeout(() => setOk(false), 2500) })
      .catch(() => setError('No se pudo copiar al portapapeles.'))
  }

  function handleImportarJSON(e) {
    const file = e.target.files[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (ev) => {
      setError(''); setOk(false)
      let parsed
      try {
        parsed = JSON.parse(ev.target.result)
        if (!Array.isArray(parsed)) throw new Error()
      } catch {
        setError('El archivo no es un JSON válido (tiene que ser una lista de movimientos).')
        return
      }
      // Mapea cat/desc (nombres del archivo) a categoria/descripcion (nombres internos
      // que usa esta pantalla, compartidos con el flujo de escaneo).
      const mapeados = parsed.map(it => ({
        fecha: it.fecha || '',
        tipo: it.tipo === 'ingreso' ? 'ingreso' : 'gasto',
        categoria: it.cat || it.categoria || '',
        importe: it.importe,
        descripcion: it.desc || it.descripcion || '',
      }))
      const sinFechaOImporte = mapeados.some(m => !m.fecha || isNaN(parseFloat(m.importe)))
      if (sinFechaOImporte) {
        setError('Cada movimiento necesita al menos fecha e importe válidos.')
        return
      }
      setOrigen('import')
      const sel = {}
      mapeados.forEach((_, i) => { sel[i] = true })
      setMovimientos(mapeados)
      setSeleccionados(sel)
      setComparado(false)
      setCoincidenciasManual([])
      setPreview(null)
      setEstado(ESTADOS.RESULTADO)
    }
    reader.readAsText(file)
    e.target.value = '' // permite reimportar el mismo archivo si se corrige y se vuelve a elegir
  }

  async function escanear(dataUrl) {
    setEstado(ESTADOS.SCANNING)
    try {
      const comprimida = await comprimirImagen(dataUrl)
      const base64 = comprimida.split(',')[1]

      const r = await fetch('/api/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64: base64, mediaType: 'image/jpeg' })
      })
      const j = await r.json()
      if (!j.ok) { setError(j.error || 'Error al procesar.'); setEstado(ESTADOS.IDLE); return }

      // Todas las líneas quedan tildadas por defecto. La detección de duplicados ya no es
      // automática: se dispara a pedido con el botón "Comparar contra la base".
      const sel = {}
      j.movimientos.forEach((_, i) => { sel[i] = true })
      setMovimientos(j.movimientos)
      setSeleccionados(sel)
      setComparado(false)
      setCoincidenciasManual([])
      setEstado(ESTADOS.RESULTADO)
    } catch (err) {
      setError('Error: ' + err.message)
      setEstado(ESTADOS.IDLE)
    }
  }

  // Se ejecuta solo cuando Javier toca "Comparar contra la base", nunca solo. Compara contra
  // los movimientos ya guardados del mes calendario actual (no contra toda la planilla), y
  // destilda las líneas en las que encuentra una posible coincidencia.
  function compararContraBase() {
    const mesActual = today().slice(0, 7)
    const datosDelMes = datos.filter(d => normalizarFechaDisplay(d.fecha).slice(0, 7) === mesActual)
    const resultado = movimientos.map(m => buscarCoincidencias(m, datosDelMes))
    setCoincidenciasManual(resultado)
    setComparado(true)
    setSeleccionados(prev => {
      const next = { ...prev }
      resultado.forEach((matches, i) => { if (matches.length) next[i] = false })
      return next
    })
  }

  function toggleSeleccion(i) {
    setSeleccionados(prev => ({ ...prev, [i]: !prev[i] }))
  }

  function updateMovimiento(i, campo, valor) {
    setMovimientos(prev => prev.map((m, idx) => idx === i ? { ...m, [campo]: valor } : m))
  }

  function agregarLineaManual() {
    setMovimientos(prev => {
      const nuevoIndex = prev.length
      setSeleccionados(sel => ({ ...sel, [nuevoIndex]: true }))
      return [...prev, { fecha: fechaMasiva || today(), tipo: 'gasto', importe: '', descripcion: '', categoria: '' }]
    })
    // La lista cambió de tamaño: la comparación anterior (si la había) ya no corresponde índice a índice.
    setComparado(false)
    setCoincidenciasManual([])
  }

  function eliminarLinea(i) {
    setMovimientos(prev => prev.filter((_, idx) => idx !== i))
    setSeleccionados(prev => {
      const next = {}
      Object.entries(prev).forEach(([k, v]) => {
        const idx = Number(k)
        if (idx < i) next[idx] = v
        else if (idx > i) next[idx - 1] = v
      })
      return next
    })
    setComparado(false)
    setCoincidenciasManual([])
  }

  async function handleGuardar() {
    const aGuardar = movimientos.filter((_, i) => seleccionados[i])
    if (!aGuardar.length) { setError('Seleccioná al menos un movimiento.'); return }
    setGuardando(true); setError('')
    try {
	for (let i = 0; i < aGuardar.length; i++) {
  	  const m = aGuardar[i]
  	  await new Promise(r => setTimeout(r, 100))
  	  await onAgregar({ id: Date.now() + i * 1000, fecha: m.fecha, tipo: m.tipo || 'gasto', cat: m.categoria, importe: parseFloat(m.importe), desc: m.descripcion })
}
      setOk(true); setEstado(ESTADOS.IDLE); setPreview(null); setMovimientos([]); setOrigen('scan'); setComparado(false); setCoincidenciasManual([])
      setTimeout(() => setOk(false), 3000)
    } catch (err) {
      setError(err.message)
    }
    setGuardando(false)
  }

  function handleReintentar() { setEstado(ESTADOS.IDLE); setPreview(null); setMovimientos([]); setError(''); setOrigen('scan'); setComparado(false); setCoincidenciasManual([]) }

  const selCount = Object.values(seleccionados).filter(Boolean).length
  const coincidencias = comparado ? coincidenciasManual : movimientos.map(() => [])
  const hayCoincidencias = comparado && coincidencias.some(c => c.length > 0)

  return (
    <div style={{ animation: 'fadeUp .3s ease' }}>
      <div style={{ marginBottom: 28 }}>
        <h1 style={{ fontSize: 22, fontWeight: 600, marginBottom: 4 }}>Escanear / Importar</h1>
        <p style={{ color: 'var(--muted)', fontSize: 13 }}>Subí una foto y Claude detecta los movimientos, o importalos desde un archivo JSON</p>
      </div>

      {estado === ESTADOS.IDLE && (
        <>
        <Card style={{ marginBottom: 14 }}>
          <input ref={inputRef} type="file" accept="image/*" capture="environment" style={{ display: 'none' }} onChange={handleImagen} />
          <div onClick={() => inputRef.current.click()}
            style={{ border: '2px dashed var(--border)', borderRadius: 10, padding: '3rem 2rem', textAlign: 'center', cursor: 'pointer', transition: 'border-color .15s' }}
            onMouseEnter={e => e.currentTarget.style.borderColor = 'var(--accent)'}
            onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--border)'}>
            <div style={{ fontSize: 40, marginBottom: 12 }}>📷</div>
            <div style={{ fontSize: 15, fontWeight: 500, marginBottom: 6 }}>Tocá para sacar una foto</div>
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>o seleccioná una imagen de tu galería</div>
            <div style={{ fontSize: 11, color: 'var(--hint)', marginTop: 8, fontFamily: "'IBM Plex Mono',monospace" }}>tickets · facturas · resúmenes de tarjeta</div>
          </div>
          {ok === true && <div style={{ textAlign: 'center', marginTop: 16, color: 'var(--green)', fontFamily: "'IBM Plex Mono',monospace", fontSize: 13 }}>✓ Movimientos guardados correctamente</div>}
        </Card>

        <Card>
          <div style={{ fontFamily: "'IBM Plex Mono',monospace", fontSize: 11, color: 'var(--muted)', letterSpacing: '.07em', textTransform: 'uppercase', marginBottom: 10 }}>
            Importar desde JSON
          </div>
          <p style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 14 }}>
            Un archivo con una lista de movimientos (fecha, tipo, categoría, importe y descripción). Usá el ejemplo como modelo para armar el tuyo.
          </p>
          <input ref={inputJsonRef} type="file" accept=".json,application/json" style={{ display: 'none' }} onChange={handleImportarJSON} />
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <Btn onClick={() => inputJsonRef.current.click()}>📂 Elegir archivo JSON</Btn>
            <Btn onClick={copiarEjemplo}>📋 Copiar ejemplo</Btn>
          </div>
          {ok === 'ejemplo' && <div style={{ marginTop: 12, color: 'var(--green)', fontFamily: "'IBM Plex Mono',monospace", fontSize: 12 }}>✓ Ejemplo copiado al portapapeles</div>}
        </Card>
        </>
      )}

      {estado === ESTADOS.SCANNING && (
        <Card>
          {preview && <img src={preview} alt="comprobante" style={{ width: '100%', maxHeight: 300, objectFit: 'contain', borderRadius: 8, marginBottom: 20 }} />}
          <div style={{ textAlign: 'center', padding: '1rem' }}>
            <Spinner />
            <span style={{ fontSize: 13, color: 'var(--muted)', fontFamily: "'IBM Plex Mono',monospace" }}>Claude está leyendo todos los movimientos…</span>
          </div>
        </Card>
      )}

      {estado === ESTADOS.RESULTADO && (
        <>
          {/* Imagen */}
          {preview && (
            <Card style={{ padding: 12, marginBottom: 14 }}>
              <img src={preview} alt="comprobante" style={{ width: '100%', maxHeight: 200, objectFit: 'contain', borderRadius: 6 }} />
            </Card>
          )}

          {/* Header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <div style={{ fontFamily: "'IBM Plex Mono',monospace", fontSize: 11, color: 'var(--accent)', letterSpacing: '.07em', textTransform: 'uppercase' }}>
            {movimientos.length} movimientos {origen === 'import' ? 'importados' : 'detectados'} — tildá los que querés guardar
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <Btn small onClick={compararContraBase}>🔍 Comparar contra la base</Btn>
              <Btn small onClick={() => { const s = {}; movimientos.forEach((_, i) => s[i] = true); setSeleccionados(s) }}>Todos</Btn>
              <Btn small onClick={() => setSeleccionados({})}>Ninguno</Btn>
            </div>
          </div>

          {comparado && !hayCoincidencias && (
            <div style={{ fontSize: 12, color: 'var(--green)', marginBottom: 14, fontFamily: "'IBM Plex Mono',monospace" }}>
              ✓ Sin coincidencias contra lo ya cargado este mes.
            </div>
          )}

          {/* Edición masiva */}
          <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, padding: '14px 16px', marginBottom: 14, display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <div>
            <div style={{ fontSize: 10, color: 'var(--muted)', fontFamily: "'IBM Plex Mono',monospace", textTransform: 'uppercase', marginBottom: 4 }}>Aplicar fecha a todos</div>
          <input type="date" value={fechaMasiva}
            onChange={e => setFechaMasiva(e.target.value)}
      style={{ background: 'var(--border)', border: '1px solid var(--hint)', borderRadius: 6, color: 'var(--text)', fontFamily: "'Syne',sans-serif", fontSize: 13, padding: '7px 10px' }}
    />
  </div>
  <div>
    <div style={{ fontSize: 10, color: 'var(--muted)', fontFamily: "'IBM Plex Mono',monospace", textTransform: 'uppercase', marginBottom: 4 }}>Prefijo descripción (máx. 10 car.)</div>
    <input
      type="text"
      maxLength={10}
      value={prefijo}
      onChange={e => setPrefijo(e.target.value)}
      placeholder="ej: TC VISA"
      style={{ background: 'var(--border)', border: '1px solid var(--hint)', borderRadius: 6, color: 'var(--text)', fontFamily: "'Syne',sans-serif", fontSize: 13, padding: '7px 10px', width: 140 }}
    />
  </div>
  <Btn
    variant="accent"
    small
    onClick={() => {
      setMovimientos(prev => prev.map(m => ({
        ...m,
        fecha: fechaMasiva || m.fecha,
        descripcion: prefijo ? `${m.descripcion} ${prefijo}` : m.descripcion
      })))
    }}
  >
    Actualizar todos
  </Btn>
</div>

          {/* Aviso + grilla de posibles duplicados */}
          {hayCoincidencias && (
            <Card style={{ padding: '14px 16px', marginBottom: 14, borderColor: '#4a3a1a' }}>
              <div style={{ fontFamily: "'IBM Plex Mono',monospace", fontSize: 11, color: 'var(--amber)', letterSpacing: '.07em', textTransform: 'uppercase', marginBottom: 10 }}>
                ⚠ Posibles duplicados (misma fecha y mismo importe que un movimiento ya cargado)
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, fontSize: 10, color: 'var(--muted)', fontFamily: "'IBM Plex Mono',monospace", textTransform: 'uppercase', marginBottom: 6 }}>
                <div>Se va a cargar</div>
                <div>Ya existe en la base</div>
              </div>
              {movimientos.map((m, i) => {
                const matches = coincidencias[i]
                if (!matches.length) return null
                return (
                  <div key={i} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, padding: '8px 0', borderTop: '1px solid #2a2419' }}>
                    <div style={{ fontSize: 12 }}>
                      <span style={{ color: 'var(--muted)' }}>{m.fecha}</span>{' '}
                      <span>{m.descripcion || '(sin descripción)'}</span>{' '}
                      <span style={{ color: 'var(--red)', fontFamily: "'IBM Plex Mono',monospace" }}>− ${Number(m.importe).toLocaleString('es-AR')}</span>
                    </div>
                    <div>
                      {matches.map((d, j) => (
                        <div key={j} style={{ fontSize: 12, marginBottom: j < matches.length - 1 ? 4 : 0 }}>
                          <span style={{ color: 'var(--muted)' }}>{d.fecha}</span>{' '}
                          <span>{d.desc || '(sin descripción)'}</span>{' '}
                          <span style={{ color: 'var(--red)', fontFamily: "'IBM Plex Mono',monospace" }}>− ${Number(d.importe).toLocaleString('es-AR')}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )
              })}
              <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 10 }}>
                Por eso vienen destildados en la lista de abajo. Si no son el mismo movimiento, tildalos para guardarlos igual.
              </div>
            </Card>
          )}

          {/* Lista de movimientos */}
          <Card style={{ padding: 0, overflow: 'hidden', marginBottom: 14 }}>
            {movimientos.map((m, i) => (
              <div key={i} style={{
                display: 'grid', gridTemplateColumns: 'auto 1fr auto', gap: 12,
                padding: '12px 16px', borderBottom: '1px solid var(--surface2)',
                background: seleccionados[i] ? 'rgba(212,240,96,.03)' : 'transparent',
                transition: 'background .15s'
              }}>
                {/* Checkbox */}
                <div onClick={() => toggleSeleccion(i)} style={{ cursor: 'pointer', paddingTop: 2 }}>
                  <div style={{
                    width: 18, height: 18, borderRadius: 4,
                    border: `2px solid ${seleccionados[i] ? 'var(--accent)' : 'var(--hint)'}`,
                    background: seleccionados[i] ? 'var(--accent)' : 'transparent',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    transition: 'all .15s'
                  }}>
                    {seleccionados[i] && <span style={{ fontSize: 11, color: 'var(--bg)', fontWeight: 700 }}>✓</span>}
                  </div>
                </div>

                {/* Campos editables */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr 1fr', gap: 8 }}>
                  <div>
                    <div style={{ fontSize: 10, color: 'var(--muted)', fontFamily: "'IBM Plex Mono',monospace", textTransform: 'uppercase', marginBottom: 3 }}>Tipo</div>
                    <select
                      value={m.tipo || 'gasto'}
                      onChange={e => {
                        const nuevoTipo = e.target.value
                        const catsNuevas = nuevoTipo === 'ingreso' ? CATS_INGRESO : CATS_GASTO
                        updateMovimiento(i, 'tipo', nuevoTipo)
                        if (!catsNuevas.includes(m.categoria)) updateMovimiento(i, 'categoria', '')
                      }}
                      style={{ width: '100%', background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: 5, color: m.tipo === 'ingreso' ? 'var(--green)' : 'var(--red)', fontFamily: "'Syne',sans-serif", fontSize: 12, padding: '5px 8px' }}
                    >
                      <option value="gasto">Gasto</option>
                      <option value="ingreso">Ingreso</option>
                    </select>
                  </div>
                  <div>
                    <div style={{ fontSize: 10, color: 'var(--muted)', fontFamily: "'IBM Plex Mono',monospace", textTransform: 'uppercase', marginBottom: 3, display: 'flex', alignItems: 'center', gap: 5 }}>
                      Fecha
                      {coincidencias[i]?.length > 0 && <span title="Posible duplicado: ya existe un movimiento con esta fecha e importe" style={{ color: 'var(--amber)' }}>⚠</span>}
                    </div>
                    <input
                      type="date" value={m.fecha || today()}
                      onChange={e => updateMovimiento(i, 'fecha', e.target.value)}
                      style={{ width: '100%', background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: 5, color: 'var(--text)', fontFamily: "'Syne',sans-serif", fontSize: 12, padding: '5px 8px' }}
                    />
                  </div>
                  <div>
                    <div style={{ fontSize: 10, color: 'var(--muted)', fontFamily: "'IBM Plex Mono',monospace", textTransform: 'uppercase', marginBottom: 3 }}>Importe</div>
                    <input
                      type="number" value={m.importe || ''}
                      onChange={e => updateMovimiento(i, 'importe', e.target.value)}
                      style={{ width: '100%', background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: 5, color: m.tipo === 'ingreso' ? 'var(--green)' : 'var(--red)', fontFamily: "'IBM Plex Mono',monospace", fontSize: 12, padding: '5px 8px' }}
                    />
                  </div>
                  <div>
                    <div style={{ fontSize: 10, color: 'var(--muted)', fontFamily: "'IBM Plex Mono',monospace", textTransform: 'uppercase', marginBottom: 3 }}>Descripción</div>
                    <input
                      type="text" value={m.descripcion || ''}
                      onChange={e => updateMovimiento(i, 'descripcion', e.target.value)}
                      style={{ width: '100%', background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: 5, color: 'var(--text)', fontFamily: "'Syne',sans-serif", fontSize: 12, padding: '5px 8px' }}
                    />
                  </div>
                  <div>
                    <div style={{ fontSize: 10, color: 'var(--muted)', fontFamily: "'IBM Plex Mono',monospace", textTransform: 'uppercase', marginBottom: 3 }}>Categoría</div>
                    <select
                      value={m.categoria || ''}
                      onChange={e => updateMovimiento(i, 'categoria', e.target.value)}
                      style={{ width: '100%', background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: 5, color: 'var(--text)', fontFamily: "'Syne',sans-serif", fontSize: 12, padding: '5px 8px' }}
                    >
                      <option value="">—</option>
                      {(m.tipo === 'ingreso' ? CATS_INGRESO : CATS_GASTO).map(c => <option key={c}>{c}</option>)}
                    </select>
                  </div>
                </div>

                {/* Eliminar */}
                <div style={{ paddingTop: 2 }}>
                  <button
                    onClick={() => eliminarLinea(i)}
                    title="Quitar esta línea"
                    style={{ background: 'transparent', border: 'none', color: 'var(--muted)', cursor: 'pointer', fontSize: 15, padding: '2px 4px', lineHeight: 1 }}
                    onMouseEnter={e => e.currentTarget.style.color = 'var(--red)'}
                    onMouseLeave={e => e.currentTarget.style.color = 'var(--muted)'}
                  >×</button>
                </div>
              </div>
            ))}

            {/* Agregar línea manual */}
            <div style={{ padding: '10px 16px' }}>
              <button
                onClick={agregarLineaManual}
                style={{
                  background: 'transparent', border: '1px dashed var(--hint)', borderRadius: 8,
                  color: 'var(--muted)', cursor: 'pointer', fontSize: 12, padding: '8px 14px',
                  fontFamily: "'Syne',sans-serif", width: '100%', transition: 'all .15s',
                }}
                onMouseEnter={e => { e.currentTarget.style.borderColor = 'var(--accent)'; e.currentTarget.style.color = 'var(--accent)' }}
                onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--hint)'; e.currentTarget.style.color = 'var(--muted)' }}
              >
                + Agregar línea manual
              </button>
            </div>
          </Card>

          {/* Resumen y botones */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            <div style={{ fontFamily: "'IBM Plex Mono',monospace", fontSize: 13, color: 'var(--muted)' }}>
              {selCount} de {movimientos.length} seleccionados ·{' '}
              {(() => {
                const sel = movimientos.filter((_, i) => seleccionados[i])
                const balance = sel.reduce((s, m) => s + (m.tipo === 'ingreso' ? 1 : -1) * parseFloat(m.importe || 0), 0)
                return (
                  <span style={{ color: balance >= 0 ? 'var(--green)' : 'var(--red)' }}>
                    {balance >= 0 ? '+' : '−'} ${Math.abs(balance).toLocaleString('es-AR', { maximumFractionDigits: 0 })}
                  </span>
                )
              })()}
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <Btn onClick={handleReintentar}>Cancelar</Btn>
              <Btn variant="accent" onClick={handleGuardar} disabled={guardando || !selCount}>
                {guardando ? <><Spinner />Guardando…</> : `Guardar ${selCount} movimiento${selCount !== 1 ? 's' : ''}`}
              </Btn>
            </div>
          </div>
        </>
      )}

      {error && (
        <div style={{ background: '#2a0f0f', border: '1px solid #3d1a1a', borderRadius: 8, padding: '12px 16px', marginTop: 12, fontSize: 13, color: 'var(--red)', fontFamily: "'IBM Plex Mono',monospace" }}>
          {error}
        </div>
      )}

      {estado === ESTADOS.IDLE && (
        <Card style={{ marginTop: 16 }}>
          <div style={{ fontFamily: "'IBM Plex Mono',monospace", fontSize: 11, color: 'var(--muted)', letterSpacing: '.07em', textTransform: 'uppercase', marginBottom: 12 }}>Tips para mejores resultados</div>
          {[['💡','Buena iluminación','Evitá sombras sobre el ticket'],['📐','Encuadre completo','Incluí todas las líneas del resumen'],['🔍','Texto nítido','Asegurate que todos los números se lean bien'],['💳','Capturas de pantalla','Funcionan perfecto para resúmenes digitales']].map(([icon,titulo,sub]) => (
            <div key={titulo} style={{ display: 'flex', gap: 12, marginBottom: 10, alignItems: 'flex-start' }}>
              <span style={{ fontSize: 18 }}>{icon}</span>
              <div><div style={{ fontSize: 13, fontWeight: 500 }}>{titulo}</div><div style={{ fontSize: 12, color: 'var(--muted)' }}>{sub}</div></div>
            </div>
          ))}
        </Card>
      )}
    </div>
  )
}
