import { useCallback, useEffect, useMemo, useState } from 'react'
import API_URL from '../api'
import './AuditLog.css'

const ACTIONS = ['CREATE', 'UPDATE', 'DELETE', 'ARCHIVE', 'RESTORE', 'COOK']

const actionLabel = value => ({
  CREATE: 'Created',
  UPDATE: 'Updated',
  DELETE: 'Deleted',
  ARCHIVE: 'Archived',
  RESTORE: 'Restored',
  COOK: 'Cooked'
}[value] || value)

const actionIcon = value => ({
  CREATE: '+',
  UPDATE: '✎',
  DELETE: '×',
  ARCHIVE: '▣',
  RESTORE: '↺',
  COOK: '♨'
}[value] || '•')

// Audit timestamps are stored by the backend as UTC. MySQL datetime strings
// do not include a timezone, so explicitly interpret those values as UTC.
const formatDate = value => {
  if (!value) return '—'
  const raw = String(value).trim()
  const hasTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw)
  const date = new Date(hasTimezone ? raw : `${raw.replace(' ', 'T')}Z`)
  if (Number.isNaN(date.getTime())) return '—'
  return `${new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short'
  }).format(date)} IST`
}

const toApiDate = value => {
  const text = String(value || '').trim()
  if (!text) return ''
  let year, month, day
  let match = text.match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
  if (match) { day = match[1]; month = match[2]; year = match[3] }
  else {
    match = text.match(/^(\d{4})-(\d{2})-(\d{2})$/)
    if (!match) return ''
    year = match[1]; month = match[2]; day = match[3]
  }
  const date = new Date(Number(year), Number(month) - 1, Number(day))
  if (date.getFullYear() !== Number(year) || date.getMonth() !== Number(month) - 1 || date.getDate() !== Number(day)) return ''
  return `${year}-${month}-${day}`
}

function AuditFilterDropdown({ label, value, options, placeholder, onChange, open, onToggle }) {
  const selected = options.find(option => option.value === value)
  return (
    <div className={`audit-custom-select ${open ? 'is-open' : ''}`}>
      <span className="audit-control-label">{label}</span>
      <button type="button" className="audit-select-trigger" aria-haspopup="listbox" aria-expanded={open} onClick={onToggle}>
        <span>{selected?.label || placeholder}</span><span className="audit-select-chevron" aria-hidden="true">⌄</span>
      </button>
      {open && (
        <div className="audit-select-menu" role="listbox" aria-label={label}>
          {options.map(option => (
            <button type="button" role="option" aria-selected={value === option.value} className={value === option.value ? 'selected' : ''} key={option.value || 'all'} onClick={() => onChange(option.value)}>
              <span>{option.label}</span>{value === option.value && <span aria-hidden="true">✓</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

const parseCalendarValue = value => {
  const match = String(value || '').match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
  if (!match) return null
  const date = new Date(Number(match[3]), Number(match[2]) - 1, Number(match[1]))
  return date.getFullYear() === Number(match[3]) && date.getMonth() === Number(match[2]) - 1 && date.getDate() === Number(match[1]) ? date : null
}

const formatCalendarValue = date => `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`

function AuditDatePicker({ label, value, onChange, open, onToggle, onClose }) {
  const selectedDate = parseCalendarValue(value)
  const [visibleMonth, setVisibleMonth] = useState(() => {
    const date = selectedDate || new Date()
    return new Date(date.getFullYear(), date.getMonth(), 1)
  })

  useEffect(() => {
    if (selectedDate) setVisibleMonth(new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1))
  }, [value])

  const year = visibleMonth.getFullYear()
  const month = visibleMonth.getMonth()
  const firstWeekday = (new Date(year, month, 1).getDay() + 6) % 7
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const today = new Date()
  const monthLabel = visibleMonth.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
  const cells = [...Array(firstWeekday).fill(null), ...Array.from({ length: daysInMonth }, (_, index) => index + 1)]
  while (cells.length % 7) cells.push(null)

  return (
    <div className={`audit-date-picker ${open ? 'is-open' : ''}`}>
      <span className="audit-control-label">{label}</span>
      <button type="button" className="audit-date-trigger" aria-haspopup="dialog" aria-expanded={open} onClick={onToggle}>
        <span className="audit-date-trigger-icon" aria-hidden="true">▦</span>
        <span className={value ? 'has-date' : 'date-placeholder'}>{value || 'Select date'}</span>
        <span className="audit-date-trigger-chevron" aria-hidden="true">⌄</span>
      </button>
      {open && (
        <div className="audit-calendar-popover" role="dialog" aria-label={`${label} calendar`}>
          <div className="audit-calendar-heading">
            <button type="button" aria-label="Previous month" onClick={() => setVisibleMonth(new Date(year, month - 1, 1))}>‹</button>
            <strong>{monthLabel}</strong>
            <button type="button" aria-label="Next month" onClick={() => setVisibleMonth(new Date(year, month + 1, 1))}>›</button>
          </div>
          <div className="audit-calendar-weekdays">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(day => <span key={day}>{day}</span>)}</div>
          <div className="audit-calendar-days">
            {cells.map((day, index) => {
              if (!day) return <span className="audit-calendar-empty" key={`empty-${index}`} />
              const isSelected = selectedDate && selectedDate.getFullYear() === year && selectedDate.getMonth() === month && selectedDate.getDate() === day
              const isToday = today.getFullYear() === year && today.getMonth() === month && today.getDate() === day
              return <button type="button" key={day} className={`${isSelected ? 'selected' : ''} ${isToday ? 'today' : ''}`} aria-pressed={Boolean(isSelected)} onClick={() => { onChange(formatCalendarValue(new Date(year, month, day))); onClose() }}>{day}</button>
            })}
          </div>
          <div className="audit-calendar-footer">
            <button type="button" onClick={() => { const now = new Date(); setVisibleMonth(new Date(now.getFullYear(), now.getMonth(), 1)); onChange(formatCalendarValue(now)); onClose() }}>Today</button>
            <button type="button" onClick={() => { onChange(''); onClose() }}>Clear date</button>
          </div>
        </div>
      )}
    </div>
  )
}

const metadataLabel = key => ({
  quantity: 'Quantity',
  unit: 'Unit',
  old_quantity: 'Previous quantity',
  new_quantity: 'New quantity',
  stock_before: 'Stock before',
  stock_after: 'Stock after',
  expiry_date: 'Expiry date',
  old_expiry_date: 'Previous expiry date',
  new_expiry_date: 'New expiry date',
  reason: 'Reason',
  status: 'Status',
  servings: 'Servings',
  price: 'Price',
  total_price: 'Total price'
}[key] || key.replace(/_/g, ' ').replace(/\b\w/g, char => char.toUpperCase()))

const formatMetadataValue = value => {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  if (Array.isArray(value)) return value.map(item => typeof item === 'object' ? JSON.stringify(item) : String(item)).join(', ')
  if (typeof value === 'object') return Object.entries(value).map(([key, item]) => `${metadataLabel(key)}: ${formatMetadataValue(item)}`).join(' · ')
  return String(value)
}

const getReadableMetadataEntries = metadata => {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) return []
  const entries = Object.entries(metadata).filter(([, value]) => value !== null && value !== undefined && value !== '')
  const quantity = metadata.quantity
  const unit = metadata.unit
  const result = []
  if (quantity !== undefined && quantity !== null && quantity !== '') {
    result.push(['quantity', unit ? `${formatMetadataValue(quantity)} ${String(unit)}${Number(quantity) === 1 ? '' : ''}` : formatMetadataValue(quantity)])
  }
  entries.forEach(([key, value]) => {
    if (key === 'quantity' || (key === 'unit' && quantity !== undefined && quantity !== null && quantity !== '')) return
    result.push([key, formatMetadataValue(value)])
  })
  return result
}

function AuditLog() {
  const [logs, setLogs] = useState([])
  const [modules, setModules] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [module, setModule] = useState('')
  const [action, setAction] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const [expanded, setExpanded] = useState(null)
  const [openFilter, setOpenFilter] = useState(null)

  // Keep only one filter popup open; close it on outside click or Escape.
  useEffect(() => {
    if (!openFilter) return undefined
    const handlePointerDown = event => {
      if (!event.target.closest('.audit-filter-wrap')) setOpenFilter(null)
    }
    const handleKeyDown = event => {
      if (event.key === 'Escape') setOpenFilter(null)
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('touchstart', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('touchstart', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [openFilter])

  const loadLogs = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const params = new URLSearchParams({ page: String(page), limit: '25' })
      if (search.trim()) params.set('search', search.trim())
      if (module) params.set('module', module)
      if (action) params.set('action', action)
      if (toApiDate(dateFrom)) params.set('date_from', toApiDate(dateFrom))
      if (toApiDate(dateTo)) params.set('date_to', toApiDate(dateTo))

      const response = await fetch(`${API_URL}/audit-logs?${params}`, {
        credentials: 'include',
        headers: { Accept: 'application/json' }
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.message || 'Unable to load audit history.')

      setLogs(Array.isArray(data.logs) ? data.logs : [])
      setModules(Array.isArray(data.modules) ? data.modules : [])
      setTotal(Number(data.total || 0))
      setTotalPages(Number(data.total_pages || 0))
    } catch (err) {
      setError(err.message || 'Unable to load audit history.')
    } finally {
      setLoading(false)
    }
  }, [page, search, module, action, dateFrom, dateTo])

  useEffect(() => { loadLogs() }, [loadLogs])
  useEffect(() => { setPage(1) }, [search, module, action, dateFrom, dateTo])

  const summary = useMemo(() => ({
    created: logs.filter(x => x.action === 'CREATE').length,
    updated: logs.filter(x => x.action === 'UPDATE').length,
    deleted: logs.filter(x => x.action === 'DELETE').length
  }), [logs])

  const clearFilters = () => {
    setSearch('')
    setModule('')
    setAction('')
    setDateFrom('')
    setDateTo('')
    setOpenFilter(null)
    setPage(1)
  }

  const hasFilters = Boolean(search || module || action || dateFrom || dateTo)
  const pageCount = Math.max(totalPages, 1)
  const firstRecord = total === 0 ? 0 : (page - 1) * 25 + 1
  const lastRecord = Math.min(page * 25, total)

  return (
    <main className="audit-page">
      <header className="audit-header">
        <div className="audit-heading-copy">
          <div className="audit-breadcrumb"><span>Admin &amp; Management</span><span className="audit-breadcrumb-separator">/</span><strong>Audit Log</strong></div>
          <div className="audit-title-row">
            <span className="audit-title-mark" aria-hidden="true">AL</span>
            <div>
              <span className="audit-eyebrow">HOUSEHOLD GOVERNANCE</span>
              <h1>Audit Log</h1>
              <p>Review and trace activity across your household.</p>
            </div>
          </div>
        </div>
        <button className="audit-refresh" type="button" onClick={loadLogs} disabled={loading}>
          <span className={loading ? 'audit-refresh-symbol is-spinning' : 'audit-refresh-symbol'} aria-hidden="true">↻</span>
          {loading ? 'Refreshing' : 'Refresh activity'}
        </button>
      </header>

      <section className="audit-summary" aria-label="Activity summary">
        <article className="audit-summary-card audit-summary-total">
          <span className="audit-summary-icon" aria-hidden="true">▤</span>
          <div className="audit-summary-copy"><span>Total matching records</span><strong>{total.toLocaleString('en-IN')}</strong><small>Based on current filters</small></div>
        </article>
        <article className="audit-summary-card">
          <span className="audit-summary-icon create" aria-hidden="true">＋</span>
          <div className="audit-summary-copy"><span>Created</span><strong>{summary.created}</strong><small>On this page</small></div>
        </article>
        <article className="audit-summary-card">
          <span className="audit-summary-icon update" aria-hidden="true">✎</span>
          <div className="audit-summary-copy"><span>Updated</span><strong>{summary.updated}</strong><small>On this page</small></div>
        </article>
        <article className="audit-summary-card">
          <span className="audit-summary-icon delete" aria-hidden="true">×</span>
          <div className="audit-summary-copy"><span>Deleted</span><strong>{summary.deleted}</strong><small>On this page</small></div>
        </article>
      </section>

      <section className="audit-panel">
        <div className="audit-panel-heading">
          <div className="audit-panel-title">
            <span className="audit-panel-icon" aria-hidden="true">≡</span>
            <div><h2>Activity history</h2><p>Latest household actions, with the newest activity first.</p></div>
          </div>
          <span className="audit-total"><span className="audit-status-dot" />{total.toLocaleString('en-IN')} records</span>
        </div>

        <div className="audit-filter-wrap">
          <div className="audit-filter-caption"><span>Filter activity</span>{hasFilters && <span className="audit-filter-active">Filters applied</span>}</div>
          <div className="audit-filters">
            <label className="audit-search">
              <span aria-hidden="true">⌕</span>
              <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search member, product or activity..." aria-label="Search audit logs" />
            </label>
            <AuditFilterDropdown
              label="Module" value={module} placeholder="All modules"
              options={[{ value: '', label: 'All modules' }, ...modules.map(item => ({ value: item, label: item }))]}
              onChange={value => { setModule(value); setOpenFilter(null) }}
              open={openFilter === 'module'} onToggle={() => setOpenFilter(current => current === 'module' ? null : 'module')}
            />
            <AuditFilterDropdown
              label="Action" value={action} placeholder="All actions"
              options={[{ value: '', label: 'All actions' }, ...ACTIONS.map(item => ({ value: item, label: actionLabel(item) }))]}
              onChange={value => { setAction(value); setOpenFilter(null) }}
              open={openFilter === 'action'} onToggle={() => setOpenFilter(current => current === 'action' ? null : 'action')}
            />
            <AuditDatePicker label="From date" value={dateFrom} onChange={setDateFrom}
              open={openFilter === 'fromDate'} onToggle={() => setOpenFilter(current => current === 'fromDate' ? null : 'fromDate')} onClose={() => setOpenFilter(null)} />
            <AuditDatePicker label="To date" value={dateTo} onChange={setDateTo}
              open={openFilter === 'toDate'} onToggle={() => setOpenFilter(current => current === 'toDate' ? null : 'toDate')} onClose={() => setOpenFilter(null)} />
            <button className="audit-clear" type="button" onClick={clearFilters} disabled={!hasFilters}>Reset filters</button>
          </div>
        </div>

        {loading ? (
          <div className="audit-state"><span className="audit-spinner" /><strong>Loading activity</strong><p>Getting the latest household records...</p></div>
        ) : error ? (
          <div className="audit-state audit-error"><span className="audit-state-symbol">!</span><strong>Unable to load audit log</strong><p>{error}</p><button type="button" onClick={loadLogs}>Try again</button></div>
        ) : logs.length === 0 ? (
          <div className="audit-state"><span className="audit-state-symbol">⌕</span><strong>No activity found</strong><p>{hasFilters ? 'Try changing your filters or reset them to see more records.' : 'Activities will appear here when household members make changes.'}</p>{hasFilters && <button type="button" onClick={clearFilters}>Reset filters</button>}</div>
        ) : (
          <>
            <div className="audit-list">
              {logs.map(log => {
                const actionKey = String(log.action || '').toLowerCase()
                const isExpanded = expanded === log.id
                return (
                  <article className={`audit-entry ${isExpanded ? 'expanded' : ''}`} key={log.id}>
                    <button className="audit-entry-main" type="button" onClick={() => setExpanded(isExpanded ? null : log.id)} aria-expanded={isExpanded}>
                      <span className={`audit-action-icon action-${actionKey}`} aria-hidden="true">{actionIcon(log.action)}</span>
                      <span className="audit-entry-content">
                        <span className="audit-entry-topline">
                          <strong className="audit-actor">{log.actor_name || `User ${log.user_id}`}</strong>
                          <span className={`audit-action-pill action-pill-${actionKey}`}>{actionLabel(log.action)}</span>
                          <span className="audit-module-pill">{log.module || 'General'}</span>
                        </span>
                        <span className="audit-description">{log.description || `${actionLabel(log.action)} ${log.entity_type || 'item'}`}</span>
                        <span className="audit-entry-meta"><span className="audit-record-name">{log.entity_name || log.entity_type || 'Household activity'}</span><span className="audit-meta-divider">•</span><span>{formatDate(log.created_at)}</span></span>
                      </span>
                      <span className="audit-expand" aria-hidden="true">{isExpanded ? '−' : '+'}</span>
                    </button>
                    {isExpanded && (
                      <div className="audit-details">
                        <div className="audit-details-heading">
                          <span className="audit-details-heading-icon" aria-hidden="true">i</span>
                          <div><strong>Activity details</strong><small>Readable information about this household change</small></div>
                        </div>
                        <div className="audit-detail-grid">
                          <div><small>Member</small><strong>{log.actor_name || `User ${log.user_id}`}</strong></div>
                          <div><small>Activity</small><strong>{actionLabel(log.action)}</strong></div>
                          <div><small>Module</small><strong>{log.module || 'General'}</strong></div>
                          <div><small>Product / record</small><strong>{log.entity_name || log.entity_type || 'Household activity'}</strong></div>
                          <div><small>Date and time</small><strong>{formatDate(log.created_at)}</strong></div>
                          <div><small>Activity ID</small><strong>#{log.id}</strong></div>
                        </div>
                        {log.description && <div className="audit-detail-description"><small>What happened</small><p>{log.description}</p></div>}
                        {getReadableMetadataEntries(log.metadata).length > 0 && (
                          <div className="audit-metadata-section">
                            <small className="audit-metadata-title">Additional information</small>
                            <div className="audit-metadata-grid">
                              {getReadableMetadataEntries(log.metadata).map(([key, value]) => (
                                <div className="audit-metadata-item" key={key}><span>{key === 'quantity' ? 'Quantity' : metadataLabel(key)}</span><strong>{value}</strong></div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </article>
                )
              })}
            </div>
            <footer className={`audit-pagination ${pageCount <= 1 ? 'single-page' : ''}`}>
              <span>Showing <strong>{firstRecord}–{lastRecord}</strong> of <strong>{total.toLocaleString('en-IN')}</strong> records</span>
              {pageCount > 1 && (
                <div className="audit-page-controls">
                  <span>Page {page} of {pageCount}</span>
                  <button type="button" disabled={page <= 1 || loading} onClick={() => setPage(p => p - 1)}>← <span>Previous</span></button>
                  <button type="button" disabled={page >= pageCount || loading} onClick={() => setPage(p => p + 1)}><span>Next</span> →</button>
                </div>
              )}
            </footer>
          </>
        )}
      </section>
      <p className="audit-footnote"><span aria-hidden="true">i</span> Audit history is read-only. Each entry records the household member who performed the action.</p>
    </main>
  )
}

export default AuditLog
