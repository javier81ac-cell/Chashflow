import React from 'react'

const s = {
  // Metric card
  metric: {
    background: 'var(--card-bg)',
    border: '1px solid var(--card-border)',
    borderRadius: 16,
    padding: '18px 20px',
    backdropFilter: 'blur(16px)',
    WebkitBackdropFilter: 'blur(16px)',
    boxShadow: '0 4px 24px rgba(0,0,0,.24)',
  },
  metricLabel: {
    fontFamily: "'IBM Plex Mono', monospace",
    fontSize: 11,
    color: 'var(--muted)',
    letterSpacing: '.07em',
    textTransform: 'uppercase',
    marginBottom: 8,
  },
  metricValue: {
    fontFamily: "'IBM Plex Mono', monospace",
    fontSize: 26,
    fontWeight: 400,
  },
  metricSub: {
    fontFamily: "'IBM Plex Mono', monospace",
    fontSize: 11,
    color: 'var(--muted)',
    marginTop: 4,
  },
  // Card
  card: {
    background: 'var(--card-bg)',
    border: '1px solid var(--card-border)',
    borderRadius: 18,
    padding: '20px 22px',
    marginBottom: 14,
    backdropFilter: 'blur(16px)',
    WebkitBackdropFilter: 'blur(16px)',
    boxShadow: '0 4px 28px rgba(0,0,0,.28)',
  },
  // Badge
  badgeGasto: {
    display: 'inline-block',
    padding: '2px 8px',
    borderRadius: 4,
    fontSize: 11,
    fontFamily: "'IBM Plex Mono', monospace",
    background: '#2a1010',
    color: 'var(--red)',
  },
  badgeIngreso: {
    display: 'inline-block',
    padding: '2px 8px',
    borderRadius: 4,
    fontSize: 11,
    fontFamily: "'IBM Plex Mono', monospace",
    background: '#0f2a1a',
    color: 'var(--green)',
  },
}

export function MetricCard({ label, value, sub, color }) {
  const colorMap = { green: 'var(--green)', red: 'var(--red)', accent: 'var(--accent)', muted: 'var(--muted)' }
  return (
    <div style={s.metric}>
      <div style={s.metricLabel}>{label}</div>
      <div style={{ ...s.metricValue, color: colorMap[color] || 'var(--text)' }}>{value}</div>
      {sub && <div style={s.metricSub}>{sub}</div>}
    </div>
  )
}

export function Card({ children, style }) {
  return <div style={{ ...s.card, ...style }}>{children}</div>
}

export function Badge({ tipo }) {
  return <span style={tipo === 'gasto' ? s.badgeGasto : s.badgeIngreso}>{tipo}</span>
}

export function Btn({ children, onClick, variant = 'default', small, disabled, style }) {
  const base = {
    padding: small ? '5px 12px' : '9px 20px',
    borderRadius: small ? 8 : 12,
    border: '1px solid var(--border)',
    background: 'transparent',
    color: 'var(--text)',
    fontSize: small ? 12 : 13,
    fontWeight: 500,
    fontFamily: "'Syne', sans-serif",
    cursor: disabled ? 'not-allowed' : 'pointer',
    opacity: disabled ? 0.4 : 1,
    transition: 'all .15s',
  }
  const variants = {
    accent: { background: 'var(--accent)', color: '#07221e', border: 'none', boxShadow: disabled ? 'none' : '0 0 0 1px var(--accent-glow), 0 4px 18px var(--accent-glow)' },
    danger: { color: 'var(--red)', borderColor: '#2a1010' },
    ghost:  { border: '1px solid transparent' },
  }
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      style={{ ...base, ...(variants[variant] || {}), ...style }}
    >
      {children}
    </button>
  )
}

export function Field({ label, children }) {
  return (
    <div>
      <label style={{ display: 'block', fontSize: 11, fontFamily: "'IBM Plex Mono',monospace", color: 'var(--muted)', letterSpacing: '.07em', textTransform: 'uppercase', marginBottom: 6 }}>
        {label}
      </label>
      {children}
    </div>
  )
}

const inputStyle = {
  width: '100%',
  background: 'var(--surface2)',
  border: '1px solid var(--border)',
  borderRadius: 10,
  color: 'var(--text)',
  fontFamily: "'Syne', sans-serif",
  fontSize: 14,
  padding: '9px 12px',
  outline: 'none',
}

export function Input(props) {
  return <input style={inputStyle} {...props} />
}

export function Select({ children, ...props }) {
  return (
    <select style={{ ...inputStyle, cursor: 'pointer' }} {...props}>
      {children}
    </select>
  )
}

export function Spinner() {
  return (
    <span style={{
      display: 'inline-block', width: 14, height: 14,
      border: '2px solid var(--border)', borderTopColor: 'var(--accent)',
      borderRadius: '50%', animation: 'spin .7s linear infinite',
      verticalAlign: 'middle', marginRight: 6,
    }} />
  )
}

export function Empty({ text }) {
  return (
    <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--hint)', fontSize: 13, fontFamily: "'IBM Plex Mono',monospace" }}>
      {text || 'Sin datos aún.'}
    </div>
  )
}

export function SectionTitle({ children }) {
  return (
    <div style={{ fontFamily: "'IBM Plex Mono',monospace", fontSize: 11, color: 'var(--muted)', letterSpacing: '.07em', textTransform: 'uppercase', marginBottom: 14 }}>
      {children}
    </div>
  )
}
