import React, { useState, useMemo } from 'react'
import { Line } from 'react-chartjs-2'
import {
  Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Filler
} from 'chart.js'
import { Card, Btn, Select, Input, Empty } from './UI'
import { getMeses, mesLabel, fmtNum, fmtFecha, CATS_GASTO, CATS_INGRESO, CHART_COLORS } from '../lib/constants'

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Filler)

function fmtEje(v) {
  if (Math.abs(v) >= 1000000) return '$' + (v / 1000000).toFixed(1) + 'M'
  if (Math.abs(v) >= 1000) return '$' + (v / 1000).toFixed(0) + 'k'
  return '$' + v
}

export default function Movimientos({ datos, onEliminar, onEditar }) {
  const [filMes, setFilMes]   = useState('')
  const [filTipo, setFilTipo] = useState('')
  const [filCat, setFilCat]   = useState('')
  const [buscar, setBuscar]   = useState('')
  const [editId, setEditId]   = useState(null)
  const [editRow, setEditRow] = useState(null)

  const meses   = useMemo(() => getMeses(datos), [datos])
  const allCats = useMemo(() => [...new Set(datos.map(d => d.cat))].sort(), [datos])

  const filtrados = useMemo(() => {
    let r = [...datos].sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id - a.id)
    if (filMes)  r = r.filter(d => d.fecha.startsWith(filMes))
    if (filTipo) r = r.filter(d => d.tipo === filTipo)
    if (filCat)  r = r.filter(d => d.cat === filCat)
    if (buscar) {
      const q = buscar.toLowerCase()
      r = r.filter(d => String(d.desc || '').toLowerCase().includes(q) || String(d.cat || '').toLowerCase().includes(q))
    }
    return r
  }, [datos, filMes, filTipo, filCat, buscar])

  const resumen = useMemo(() => {
    const totGasto = filtrados.filter(d => d.tipo === 'gasto').reduce((a, d) => a + d.importe, 0)
    const totIngreso = filtrados.filter(d => d.tipo === 'ingreso').reduce((a, d) => a + d.importe, 0)
    const hayGasto = totGasto > 0
    const hayIngreso = totIngreso > 0

    if (hayGasto && hayIngreso) {
      const balance = totIngreso - totGasto
      return { label: 'Balance', valor: Math.abs(balance), tipo: balance >= 0 ? 'ingreso' : 'gasto' }
    }
    if (hayIngreso) return { label: 'Total ingresos', valor: totIngreso, tipo: 'ingreso' }
    if (hayGasto)   return { label: 'Total gastos', valor: totGasto, tipo: 'gasto' }
    return { label: 'Total', valor: 0, tipo: null }
  }, [filtrados])

  // Evolución mes a mes: respeta tipo/categoría/búsqueda pero ignora el filtro de mes
  // (solo tiene sentido ver una línea en el tiempo cuando no se filtró a un mes puntual).
  const sinFiltroDeMes = useMemo(() => {
    let r = [...datos]
    if (filTipo) r = r.filter(d => d.tipo === filTipo)
    if (filCat)  r = r.filter(d => d.cat === filCat)
    if (buscar) {
      const q = buscar.toLowerCase()
      r = r.filter(d => String(d.desc || '').toLowerCase().includes(q) || String(d.cat || '').toLowerCase().includes(q))
    }
    return r
  }, [datos, filTipo, filCat, buscar])

  const evolucion = useMemo(() => {
    const porMes = {}
    sinFiltroDeMes.forEach(d => {
      const m = d.fecha.slice(0, 7)
      const signo = filTipo ? 1 : (d.tipo === 'ingreso' ? 1 : -1)
      porMes[m] = (porMes[m] || 0) + signo * d.importe
    })
    const mesesOrdenados = Object.keys(porMes).sort()
    return {
      labels: mesesOrdenados.map(mesLabel),
      valores: mesesOrdenados.map(m => porMes[m]),
    }
  }, [sinFiltroDeMes, filTipo])

  const colorEvolucion = filTipo === 'ingreso' ? CHART_COLORS.green : filTipo === 'gasto' ? CHART_COLORS.red : CHART_COLORS.accent

  function empezarEdicion(m) {
    setEditId(m.id)
    setEditRow({ ...m })
  }

  async function guardarEdicion() {
    await onEditar({ ...editRow, importe: parseFloat(editRow.importe) })
    setEditId(null)
    setEditRow(null)
  }

  function exportCSV() {
    const rows = ['id,fecha,tipo,categoria,importe,descripcion',
      ...filtrados.map(d => `${d.id},${d.fecha},${d.tipo},"${d.cat}",${d.importe},"${d.desc||''}"`)
    ].join('\n')
    dl(rows, `finanzas_${new Date().toISOString().slice(0,10)}.csv`, 'text/csv')
  }

  function exportJSON() {
    dl(JSON.stringify(datos, null, 2), `finanzas_${new Date().toISOString().slice(0,10)}.json`, 'application/json')
  }


  function dl(content, name, type) {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([content], { type }))
    a.download = name
    a.click()
  }

  const selStyle = { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 7, color: 'var(--text)', fontFamily: "'Syne',sans-serif", fontSize: 13, padding: '7px 10px', outline: 'none' }

  return (
    <div style={{ animation: 'fadeUp .3s ease' }}>
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontSize: 22, fontWeight: 600, marginBottom: 4 }}>Movimientos</h1>
        <p style={{ color: 'var(--muted)', fontSize: 13 }}>Historial completo</p>
      </div>

      {/* Filtros */}
      <div style={{ display: 'flex', gap: 10, marginBottom: 16, flexWrap: 'wrap', alignItems: 'center' }}>
        <select style={selStyle} value={filMes} onChange={e => setFilMes(e.target.value)}>
          <option value="">Todos los meses</option>
          {meses.map(m => <option key={m} value={m}>{mesLabel(m)}</option>)}
        </select>
        <select style={selStyle} value={filTipo} onChange={e => setFilTipo(e.target.value)}>
          <option value="">Todo</option>
          <option value="gasto">Gastos</option>
          <option value="ingreso">Ingresos</option>
        </select>
        <select style={selStyle} value={filCat} onChange={e => setFilCat(e.target.value)}>
          <option value="">Todas las categorías</option>
          {allCats.map(c => <option key={c}>{c}</option>)}
        </select>
        <input
          style={{ ...selStyle, minWidth: 160 }}
          placeholder="Buscar descripción o categoría…"
          value={buscar}
          onChange={e => setBuscar(e.target.value)}
        />
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
          <Btn small onClick={exportCSV}>Exportar CSV</Btn>
          <Btn small onClick={exportJSON}>Exportar JSON</Btn>
        </div>
      </div>

      <Card style={{ padding: '14px 20px', marginBottom: 16, display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap' }}>
        <span style={{ fontFamily: "'IBM Plex Mono',monospace", fontSize: 11, color: 'var(--muted)', letterSpacing: '.07em', textTransform: 'uppercase' }}>
          {resumen.label}
        </span>
        <span style={{
          fontFamily: "'IBM Plex Mono',monospace", fontSize: 20, fontWeight: 600,
          color: resumen.tipo === 'gasto' ? 'var(--red)' : resumen.tipo === 'ingreso' ? 'var(--green)' : 'var(--muted)',
        }}>
          {resumen.tipo === 'gasto' ? '−' : resumen.tipo === 'ingreso' ? '+' : ''} ${fmtNum(resumen.valor)}
        </span>
        <span style={{ fontSize: 11, color: 'var(--muted)', marginLeft: 'auto' }}>
          {filtrados.length} movimiento{filtrados.length !== 1 ? 's' : ''}
        </span>
      </Card>

      <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start' }}>
      <Card style={{ padding: 0, overflow: 'hidden', flex: 1, minWidth: 0 }}>
        {filtrados.length === 0 ? <Empty text="Sin movimientos para estos filtros." /> : (
          <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', minWidth: 640, borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border)' }}>
                {['Fecha', 'Descripción', 'Categoría', 'Tipo', 'Importe', ''].map(h => (
                  <th key={h} style={{ textAlign: h === 'Importe' ? 'right' : 'left', padding: '10px 16px', fontSize: 11, fontFamily: "'IBM Plex Mono',monospace", color: 'var(--muted)', letterSpacing: '.06em', textTransform: 'uppercase', fontWeight: 400 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtrados.map(m => (
                editId === m.id ? (
                  <tr key={m.id} style={{ borderBottom: '1px solid var(--surface2)', background: 'var(--surface)' }}>
                    <td style={{ padding: '8px 16px' }}>
                      <input type="date" value={editRow.fecha} onChange={e => setEditRow({ ...editRow, fecha: e.target.value })}
                        style={{ background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: 6, color: 'var(--text)', fontSize: 12, padding: '5px 8px', fontFamily: "'IBM Plex Mono',monospace" }} />
                    </td>
                    <td style={{ padding: '8px 8px' }}>
                      <input value={editRow.desc || ''} onChange={e => setEditRow({ ...editRow, desc: e.target.value })}
                        style={{ background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: 6, color: 'var(--text)', fontSize: 13, padding: '5px 8px', width: '100%' }} />
                    </td>
                    <td style={{ padding: '8px 8px' }}>
                      <select value={editRow.cat} onChange={e => setEditRow({ ...editRow, cat: e.target.value })} style={selStyle}>
                        {(editRow.tipo === 'gasto' ? CATS_GASTO : CATS_INGRESO).map(c => <option key={c}>{c}</option>)}
                      </select>
                    </td>
                    <td style={{ padding: '8px 8px' }}>
                      <select value={editRow.tipo} onChange={e => setEditRow({ ...editRow, tipo: e.target.value, cat: '' })} style={selStyle}>
                        <option value="gasto">gasto</option>
                        <option value="ingreso">ingreso</option>
                      </select>
                    </td>
                    <td style={{ padding: '8px 16px', textAlign: 'right' }}>
                      <input type="number" value={editRow.importe} onChange={e => setEditRow({ ...editRow, importe: e.target.value })}
                        style={{ background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: 6, color: 'var(--text)', fontSize: 13, padding: '5px 8px', width: 90, textAlign: 'right', fontFamily: "'IBM Plex Mono',monospace" }} />
                    </td>
                    <td style={{ padding: '8px 12px', display: 'flex', gap: 6 }}>
                      <Btn small variant="accent" onClick={guardarEdicion}>✓</Btn>
                      <Btn small onClick={() => { setEditId(null); setEditRow(null) }}>✕</Btn>
                    </td>
                  </tr>
                ) : (
                <tr key={m.id} style={{ borderBottom: '1px solid var(--surface2)' }}>
                  <td style={{ padding: '10px 16px', fontFamily: "'IBM Plex Mono',monospace", fontSize: 12, color: 'var(--muted)', whiteSpace: 'nowrap' }}>{fmtFecha(m.fecha)}</td>
                  <td style={{ padding: '10px 8px', fontSize: 13 }}>{m.desc || '—'}</td>
                  <td style={{ padding: '10px 8px', fontSize: 12, fontFamily: "'IBM Plex Mono',monospace", color: 'var(--muted)' }}>{m.cat}</td>
                  <td style={{ padding: '10px 8px' }}>
                    <span style={{ display: 'inline-block', padding: '2px 8px', borderRadius: 4, fontSize: 11, fontFamily: "'IBM Plex Mono',monospace", background: m.tipo === 'gasto' ? '#2a0f0f' : '#0f2a1a', color: m.tipo === 'gasto' ? 'var(--red)' : 'var(--green)' }}>{m.tipo}</span>
                  </td>
                  <td style={{ padding: '10px 16px', textAlign: 'right', fontFamily: "'IBM Plex Mono',monospace", fontSize: 13, color: m.tipo === 'gasto' ? 'var(--red)' : 'var(--green)', whiteSpace: 'nowrap' }}>
                    {m.tipo === 'gasto' ? '−' : '+'} ${fmtNum(m.importe)}
                  </td>
                  <td style={{ padding: '10px 12px', display: 'flex', gap: 6 }}>
                    <Btn small onClick={() => empezarEdicion(m)}>✎</Btn>
                    <Btn small variant="danger" onClick={() => { if (confirm('¿Eliminar este movimiento?')) onEliminar(m.id) }}>×</Btn>
                  </td>
                </tr>
                )
              ))}
            </tbody>
          </table>
          </div>
        )}
      </Card>

      {!filMes && (
        <Card style={{ width: 460, flexShrink: 0, padding: '16px 18px' }}>
          <div style={{ fontFamily: "'IBM Plex Mono',monospace", fontSize: 11, color: 'var(--muted)', letterSpacing: '.07em', textTransform: 'uppercase', marginBottom: 4 }}>
            Evolución mensual
          </div>
          <div style={{ fontSize: 11, color: 'var(--hint)', marginBottom: 12 }}>
            Según los filtros de tipo, categoría y búsqueda
          </div>
          {evolucion.labels.length < 2 ? (
            <Empty text="No hay suficientes meses para graficar." />
          ) : (
            <div style={{ height: 280 }}>
              <Line
                data={{
                  labels: evolucion.labels,
                  datasets: [{
                    data: evolucion.valores,
                    borderColor: colorEvolucion,
                    backgroundColor: colorEvolucion + '33',
                    pointBackgroundColor: colorEvolucion,
                    pointRadius: 3,
                    tension: 0.3,
                    fill: true,
                  }],
                }}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  plugins: { legend: { display: false } },
                  scales: {
                    x: { ticks: { color: CHART_COLORS.muted, font: { size: 10 } }, grid: { display: false } },
                    y: { ticks: { color: CHART_COLORS.muted, font: { size: 10 }, callback: fmtEje }, grid: { color: CHART_COLORS.grid } },
                  },
                }}
              />
            </div>
          )}
        </Card>
      )}
      </div>
    </div>
  )
}
