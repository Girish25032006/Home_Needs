import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import './PurchaseTracking.css'

import API_URL from '../api'

function PurchaseTracking({

  selectedProduct,

  onPurchaseSaved

}) {

  const [productName, setProductName] = useState('')

  const [productDropdownOpen, setProductDropdownOpen] = useState(false)

  const productFieldRef = useRef(null)

  const [quantity, setQuantity] = useState('')

  const [unit, setUnit] = useState('Kg')

  const [amountPaid, setAmountPaid] = useState('')

  const [purchaseDate, setPurchaseDate] = useState('')

  const [expiryDate, setExpiryDate] = useState('')

  const [expiredStockModal, setExpiredStockModal] = useState(null)

  // Regular purchases teach the recurring pattern; additional purchases only add stock.

  const [purchaseType, setPurchaseType] = useState('regular')

  const [purchases, setPurchases] = useState([])

  // Product suggestions are sourced from Product Management.

  const [availableProducts, setAvailableProducts] = useState([])

  const [loading, setLoading] = useState(false)
  const [toast, setToast] = useState(null)
  const toastTimerRef = useRef(null)

  const showToast = (message, type = 'info') => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
    setToast({ message, type })
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null)
      toastTimerRef.current = null
    }, 3500)
  }

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
    }
  }, [])

  const [showPurchaseConfirm, setShowPurchaseConfirm] = useState(false)

  const currentDate = new Date()

  const currentYear = currentDate.getFullYear()

  const currentMonth = currentDate.getMonth()

  const [selectedYear, setSelectedYear] =

    useState(currentYear)

  const [selectedMonth, setSelectedMonth] =

    useState(null)

  const months = [

    'January',

    'February',

    'March',

    'April',

    'May',

    'June',

    'July',

    'August',

    'September',

    'October',

    'November',

    'December'

  ]

// -----------------------------------

  // FETCH PRODUCTS FROM PRODUCT MANAGEMENT

  const fetchAvailableProducts = async () => {

    try {

      const response = await fetch(`${API_URL}/`, { credentials: 'include' })

      if (!response.ok) throw new Error('Failed to fetch Product Management products')

      const data = await response.json()

      setAvailableProducts(Array.isArray(data) ? data : [])

    } catch (error) {

      console.error('Error fetching Product Management products:', error)

      setAvailableProducts([])

    }

  }

  useEffect(() => {

    fetchAvailableProducts()

    const refreshProducts = () => fetchAvailableProducts()

    window.addEventListener('productsUpdated', refreshProducts)

    return () => window.removeEventListener('productsUpdated', refreshProducts)

  }, [])

  // Close the custom product menu when the user clicks outside it.

  useEffect(() => {

    const handleOutsideClick = (event) => {

      if (productFieldRef.current && !productFieldRef.current.contains(event.target)) {

        setProductDropdownOpen(false)

      }

    }

    document.addEventListener('mousedown', handleOutsideClick)

    document.addEventListener('touchstart', handleOutsideClick)

    return () => {

      document.removeEventListener('mousedown', handleOutsideClick)

      document.removeEventListener('touchstart', handleOutsideClick)

    }

  }, [])

  // FETCH PURCHASE HISTORY

  // -----------------------------------

  const fetchPurchases = async () => {

    try {

      const response = await fetch(

        `${API_URL}/purchases`,

        {

          credentials: 'include'

        }

      )

      if (!response.ok) {

        throw new Error(

          'Failed to fetch purchases'

        )

      }

      const data = await response.json()

      setPurchases(

        Array.isArray(data) ? data : []

      )

    } catch (error) {

      console.error(

        'Error fetching purchases:',

        error

      )

      setPurchases([])

    }

  }

  useEffect(() => {

    fetchPurchases()

  }, [])

  // -----------------------------------

  // FILL PRODUCT DETAILS

  // FROM SHOPPING LIST

  // -----------------------------------

  useEffect(() => {

    if (selectedProduct) {

      setProductName(

        selectedProduct.product_name ||

        selectedProduct.productName ||

        ''

      )

      setUnit(

        selectedProduct.unit || 'Kg'

      )

      setQuantity(

        selectedProduct.required_quantity

          ? String(

              selectedProduct.required_quantity

            )

          : ''

      )

      setAmountPaid('')

      setPurchaseDate('')

      setExpiryDate('')

      setExpiredStockModal(null)

    }

  }, [selectedProduct])

  // -----------------------------------

  // AVAILABLE YEARS

  // Current year is always available.

  // Older years appear if purchase data

  // exists for those years.

  // Future years are not shown.

  // -----------------------------------

  const availableYears = useMemo(() => {

    const years = new Set()

    years.add(currentYear)

    purchases.forEach((purchase) => {

      const parts = getDateParts(

        purchase.purchase_date

      )

      if (

        parts.year &&

        parts.year <= currentYear

      ) {

        years.add(parts.year)

      }

    })

    return Array.from(years).sort(

      (a, b) => b - a

    )

  }, [purchases, currentYear])

  // -----------------------------------

  // MONTHS FOR SELECTED YEAR

  //

  // Past year  -> all 12 months

  // Current year -> only months up to

  // the current month

  // -----------------------------------

  const visibleMonths = useMemo(() => {

    const lastMonth =

      selectedYear === currentYear

        ? currentMonth

        : 11

    return months

      .map((monthName, monthIndex) => ({

        monthName,

        monthIndex

      }))

      .filter(

        (month) =>

          month.monthIndex <= lastMonth

      )

  }, [

    selectedYear,

    currentYear,

    currentMonth

  ])

  // -----------------------------------

  // MONTH DATA

  // -----------------------------------

  const monthlyData = useMemo(() => {

    return visibleMonths.map(

      ({ monthName, monthIndex }) => {

        const monthPurchases =

          purchases.filter((purchase) => {

            const parts = getDateParts(

              purchase.purchase_date

            )

            return (

              parts.year === selectedYear &&

              parts.month === monthIndex

            )

          })

        const totalAmount =

          monthPurchases.reduce(

            (total, purchase) =>

              total +

              Number(

                purchase.total_price || 0

              ),

            0

          )

        return {

          monthName,

          monthIndex,

          purchases: monthPurchases,

          purchaseCount:

            monthPurchases.length,

          totalAmount

        }

      }

    )

  }, [

    purchases,

    selectedYear,

    visibleMonths

  ])

  const selectedMonthData =

    selectedMonth === null

      ? null

      : monthlyData.find(

          (month) =>

            month.monthIndex === selectedMonth

        )

  // Suggestions come only from the Product Management catalogue.

  const productSuggestions = useMemo(() => {

    const uniqueProducts = new Map()

    availableProducts.forEach((product) => {

      const name = String(product.product_name || product.productName || product.name || '').trim()

      if (name) {

        uniqueProducts.set(name.toLowerCase(), {

          id: product.id,

          name,

          unit: product.unit || 'Kg'

        })

      }

    })

    return Array.from(uniqueProducts.values()).sort((a, b) => a.name.localeCompare(b.name))

  }, [availableProducts])

  const handleProductNameChange = (value) => {

    setProductName(value)

    const selected = productSuggestions.find(

      (product) => product.name.toLowerCase() === value.trim().toLowerCase()

    )

    if (selected) setUnit(selected.unit)

  }

  const filteredProductSuggestions = useMemo(() => {

    const query = productName.trim().toLowerCase()

    if (!query) return productSuggestions

    return productSuggestions.filter((product) =>

      product.name.toLowerCase().includes(query)

    )

  }, [productName, productSuggestions])

  const selectProductSuggestion = (product) => {

    setProductName(product.name)

    setUnit(product.unit)

    setProductDropdownOpen(false)

  }

  // SAVE PURCHASE

  // -----------------------------------

  const handleSave = async (confirmDiscardExpired = false) => {

    if (

      !productName.trim() ||

      !quantity ||

      amountPaid === '' ||

      !purchaseDate

    ) {

      showToast('Please fill all purchase details.', 'warning')

      return

    }

    if (

      !Number.isFinite(

        Number(quantity)

      ) ||

      Number(quantity) <= 0 ||

      !Number.isFinite(

        Number(amountPaid)

      ) ||

      Number(amountPaid) < 0

    ) {

      showToast('Enter a valid quantity and amount.', 'warning')

      return

    }

    setLoading(true)

    const purchase = {

      productName:

        productName.trim(),

      quantity:

        Number(quantity),

      unit,

      amountPaid:

        Number(amountPaid),

      purchaseDate,

      // Expiry date is optional; send null when the field is left blank.

      expiryDate: expiryDate || null,

      // The second request must tell Flask that the user confirmed discard.

      confirm_discard_expired: confirmDiscardExpired,

      purchase_type: purchaseType,

    }

    try {

      const response =

        await fetch(

          `${API_URL}/purchases`,

          {

            method: 'POST',

            credentials: 'include',

            headers: {

              'Content-Type':

                'application/json'

            },

            body:

              JSON.stringify(purchase)

          }

        )

      const data =

        await response.json()

      if (

        response.status === 409 &&

        data.code === 'EXPIRED_STOCK_CONFIRMATION_REQUIRED'

      ) {

        setExpiredStockModal(data)

        return

      }

      if (!response.ok) {

        throw new Error(data.message || 'Failed to save purchase')

      }

      setExpiredStockModal(null)

      await fetchPurchases()

      window.dispatchEvent(

        new Event('productsUpdated')

      )

      window.dispatchEvent(

        new Event('purchaseUpdated')

      )

      window.dispatchEvent(

        new Event('aiPredictionsUpdated')

      )

      if (

        selectedProduct &&

        onPurchaseSaved

      ) {

        try {

          await onPurchaseSaved(

            selectedProduct

          )

        } catch (callbackError) {

          console.error(

            'Shopping List update error:',

            callbackError

          )

        }

      }

setShowPurchaseConfirm(false)

      setProductName('')

      setQuantity('')

      setUnit('Kg')

      setAmountPaid('')

      setPurchaseDate('')

      setExpiryDate('')

      setPurchaseType('regular')
      showToast('Purchase saved successfully.', 'success')

    } catch (error) {

      console.error(

        'Error saving purchase:',

        error

      )

      showToast(error.message || 'Unable to connect to backend.', 'error')

    } finally {

      setLoading(false)

    }

  }

  // -----------------------------------

  // FORMAT DATE

  // -----------------------------------

  const formatDate = (date) => {

    const parts = getDateParts(date)

    if (!parts.year) {

      return date || ''

    }

    return new Date(

      parts.year,

      parts.month,

      parts.day

    ).toLocaleDateString(

      'en-IN',

      {

        day: 'numeric',

        month: 'long',

        year: 'numeric'

      }

    )

  }

  // -----------------------------------

  // PDF BUTTON

  //

  // Groups same product + same unit.

  //

  // Example:

  // Rice 25 Kg on Oct 2

  // Rice 5 Kg on Oct 28

  // becomes:

  // Rice = 30 Kg

  // -----------------------------------

  const handleDownloadPDF = (

    monthData

  ) => {

    if (

      !monthData ||

      monthData.purchases.length === 0

    ) {

      showToast(`No purchases available for ${monthData?.monthName || 'this month'}.`, 'info')

      return

    }

    createPurchasePDF(

      monthData.monthName,

      selectedYear,

      monthData.purchases

    )

  }

  return (

    <div className="purchase-tracking">
      {toast && createPortal(
        <div className={`purchase-toast purchase-toast-${toast.type}`} role="status" aria-live="polite">
          <span className="purchase-toast-indicator" aria-hidden="true" />
          <span className="purchase-toast-message">{toast.message}</span>
          <button
            type="button"
            className="purchase-toast-close"
            aria-label="Dismiss notification"
            onClick={() => {
              if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
              toastTimerRef.current = null
              setToast(null)
            }}
          >
            ×
          </button>
        </div>,
        document.body
      )}


      {expiredStockModal && (

        <div className="expired-purchase-overlay" role="presentation">

          <div className="expired-purchase-modal" role="dialog" aria-modal="true" aria-labelledby="expired-purchase-title">

            <div className="expired-purchase-icon">⚠️</div>

            <h2 id="expired-purchase-title">Expired Stock Found</h2>

            <p><strong>{expiredStockModal.product_name}</strong> has{' '}

              {Number(expiredStockModal.quantity).toLocaleString('en-IN')} {expiredStockModal.unit} remaining.</p>

            <p className="expired-purchase-date">Expiry date: {expiredStockModal.expiry_date}</p>

            <p>Discard this expired stock before adding the new purchase? The discarded quantity will be recorded in Expiry Tracking history, and your new purchase will be added as fresh stock.</p>

            <div className="expired-purchase-actions">

              <button type="button" className="expired-purchase-cancel"

                onClick={() => setExpiredStockModal(null)} disabled={loading}>Cancel</button>

              <button type="button" className="expired-purchase-confirm"

                onClick={() => handleSave(true)} disabled={loading}>

                {loading ? 'Processing...' : 'Discard & Continue'}

              </button>

            </div>

          </div>

        </div>

      )}

      {showPurchaseConfirm && (

        <div className="purchase-confirm-overlay" role="presentation">

          <div

            className="purchase-confirm-modal"

            role="dialog"

            aria-modal="true"

            aria-labelledby="purchase-confirm-title"

          >

            <div className="purchase-confirm-icon">🛒</div>

            <h2 id="purchase-confirm-title">Confirm Purchase</h2>

            <p>Please confirm the purchase details before saving.</p>

            <div className="purchase-confirm-summary">

              <div>

                <span>Product</span>

                <strong>{productName.trim() || '—'}</strong>

              </div>

              <div>

                <span>Quantity</span>

                <strong>{quantity || '—'} {unit}</strong>

              </div>

              <div>

                <span>Amount</span>

                <strong>₹{amountPaid === '' ? '—' : Number(amountPaid).toFixed(2)}</strong>

              </div>

              <div>

                <span>Purchase Date</span>

                <strong>{purchaseDate || '—'}</strong>

              </div>

            </div>

            <div className="purchase-confirm-actions">

              <button

                type="button"

                className="purchase-confirm-cancel"

                onClick={() => setShowPurchaseConfirm(false)}

                disabled={loading}

              >

                Cancel

              </button>

              <button

                type="button"

                className="purchase-confirm-save"

                onClick={() => handleSave(false)}

                disabled={loading}

              >

                {loading ? 'Saving...' : 'Confirm & Save'}

              </button>

            </div>

          </div>

        </div>

      )}

      <div className="page-title">

        <h1>

          🧾 Purchase Tracking

        </h1>

        <p>

          Keep track of your household purchases

        </p>

      </div>

      <div className="purchase-form">

<div className="form-group purchase-product-field" ref={productFieldRef}>

          <label htmlFor="purchase-product-name">Product Name</label>

          <div className="purchase-product-input-wrap">

            <input

              id="purchase-product-name"

              type="text"

              autoComplete="off"

              role="combobox"

              aria-autocomplete="list"

              aria-expanded={productDropdownOpen}

              aria-controls="purchase-product-options"

              placeholder="Search your saved products..."

              value={productName}

              onFocus={() => setProductDropdownOpen(true)}

              onChange={(event) => {

                handleProductNameChange(event.target.value)

                setProductDropdownOpen(true)

              }}

              onKeyDown={(event) => {

                if (event.key === 'Escape') setProductDropdownOpen(false)

                if (event.key === 'Enter' && filteredProductSuggestions.length === 1) {

                  event.preventDefault()

                  selectProductSuggestion(filteredProductSuggestions[0])

                }

              }}

            />

            {productDropdownOpen && (

              <div className="purchase-product-dropdown" id="purchase-product-options" role="listbox">

                {filteredProductSuggestions.length > 0 ? (

                  <>

                    <div className="purchase-product-dropdown-heading">

                      {productName.trim() ? 'Matching saved products' : 'Your saved products'}

                    </div>

                    {filteredProductSuggestions.slice(0, 50).map((product) => (

                      <button

                        type="button"

                        className="purchase-product-option"

                        key={product.id ?? product.name}

                        role="option"

                        aria-selected={product.name.toLowerCase() === productName.trim().toLowerCase()}

                        onMouseDown={(event) => event.preventDefault()}

                        onClick={() => selectProductSuggestion(product)}

                      >

                        <span className="purchase-product-option-icon" aria-hidden="true">▦</span>

                        <span className="purchase-product-option-name">{product.name}</span>

                        <span className="purchase-product-option-unit">{product.unit}</span>

                      </button>

                    ))}

                    {filteredProductSuggestions.length > 50 && (

                      <div className="purchase-product-dropdown-footer">

                        Keep typing to narrow down the list.

                      </div>

                    )}

                  </>

                ) : (

                  <div className="purchase-product-empty">

                    <strong>No matching saved product</strong>

                    <span>You can still enter a product name manually.</span>

                  </div>

                )}

              </div>

            )}

          </div>

          <small className="purchase-product-hint">

            Suggestions are taken from your Product Management.

          </small>

        </div>

        <div className="form-row">

          <div className="form-group">

            <label>

              Quantity

            </label>

            <input

              type="number"

              min="0.01"

              step="any"

              placeholder="Example: 5"

              value={quantity}

              onChange={(e) =>

                setQuantity(

                  e.target.value

                )

              }

            />

          </div>

          <div className="form-group">

            <label>

              Unit

            </label>

            <CustomUnitDropdown value={unit} onChange={setUnit} />

          </div>

        </div>

        <div className="form-row">

          <div className="form-group">

            <label>

              Amount Paid (₹)

            </label>

            <input

              type="number"

              min="0"

              step="any"

              placeholder="Example: 300"

              value={amountPaid}

              onChange={(e) =>

                setAmountPaid(

                  e.target.value

                )

              }

            />

          </div>

          <div className="form-group purchase-date-group">

            <label>Purchase Date</label>

            <HomyCareDatePicker

              value={purchaseDate}

              onChange={setPurchaseDate}

              placeholder="Select purchase date"

            />

          </div>

          <div className="form-group expiry-date-group">

            <label>

              Expiry Date <span className="optional-field-label">(Optional)</span>

            </label>

            <HomyCareDatePicker

              value={expiryDate}

              onChange={setExpiryDate}

              min={purchaseDate || undefined}

              placeholder="Select expiry date"

              allowClear

            />

          </div>

        </div>

        <div className="form-group purchase-type-group">

          <label>Purchase Type</label>

          <div

            className="purchase-type-options"

            role="radiogroup"

            aria-label="Purchase type"

            style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}

          >

            <label

              className={`purchase-type-option ${purchaseType === 'regular' ? 'selected' : ''}`}

              style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', padding: '13px', border: purchaseType === 'regular' ? '1.5px solid #15945b' : '1px solid #d9e7dc', borderRadius: '12px', background: purchaseType === 'regular' ? '#effaf2' : '#fff', cursor: 'pointer' }}

            >

              <input

                type="radio"

                name="purchaseType"

                value="regular"

                checked={purchaseType === 'regular'}

                onChange={() => setPurchaseType('regular')}

              />

              <span className="purchase-type-option-content">

                <strong>Regular Purchase</strong>

                <small>Helps AI learn your normal buying pattern.</small>

              </span>

            </label>

            <label

              className={`purchase-type-option ${purchaseType === 'additional' ? 'selected' : ''}`}

              style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', padding: '13px', border: purchaseType === 'additional' ? '1.5px solid #e99a32' : '1px solid #d9e7dc', borderRadius: '12px', background: purchaseType === 'additional' ? '#fff8eb' : '#fff', cursor: 'pointer' }}

            >

              <input

                type="radio"

                name="purchaseType"

                value="additional"

                checked={purchaseType === 'additional'}

                onChange={() => setPurchaseType('additional')}

              />

              <span className="purchase-type-option-content">

                <strong>Additional Purchase</strong>

                <small>Adds extra stock without learning a new regular interval.</small>

              </span>

            </label>

          </div>

        </div>

        <button

          className="purchase-save-button"

          onClick={() => setShowPurchaseConfirm(true)}

          disabled={loading}

        >

          {loading

            ? 'Saving...'

            : '💾 Save Purchase'}

        </button>

      </div>

      <div className="purchase-period-header">

        <div>

          <h2>

            📅 Purchase Overview

          </h2>

          <p>

            Select a year to view monthly purchases

          </p>

        </div>

        <div className="year-selector">

          <label>Year</label>

          <details className="year-dropdown">

            <summary className="year-dropdown-trigger">

              <span>{selectedYear}</span>

              <span className="year-dropdown-chevron">⌄</span>

            </summary>

            <div className="year-dropdown-menu">

              {availableYears.map((year) => (

                <button

                  key={year}

                  type="button"

                  className={`year-dropdown-option ${

                    Number(selectedYear) === Number(year) ? 'is-selected' : ''

                  }`}

                  onClick={(e) => {

                    setSelectedYear(Number(year));

                    setSelectedMonth(null);

                    e.currentTarget.closest('details').open = false;

                  }}

                >

                  <span>{year}</span>

                  {Number(selectedYear) === Number(year) && <span>✓</span>}

                </button>

              ))}

            </div>

          </details>

        </div>

      </div>

      {selectedMonth === null ? (

        <div className="month-grid">

          {monthlyData.map(

            (month) => (

              <div

                className={`month-card ${

                  month.purchaseCount === 0

                    ? 'empty'

                    : ''

                }`}

                key={month.monthIndex}

              >

                <button

                  type="button"

                  className="month-card-main"

                  onClick={() =>

                    setSelectedMonth(

                      month.monthIndex

                    )

                  }

                  aria-label={`View ${month.monthName} ${selectedYear} purchases`}

                >

                  <div className="month-card-top">

                    <div className="month-icon">

                      🛒

                    </div>

                    <span>

                      {month.purchaseCount === 0

                        ? 'No Purchases'

                        : `${month.purchaseCount} ${

                            month.purchaseCount === 1

                              ? 'Purchase'

                              : 'Purchases'

                          }`}

                    </span>

                  </div>

                  <h3>

                    {month.monthName}

                  </h3>

                  <div className="month-card-details">

                    <div>

                      <small>

                        Total Spent

                      </small>

                      <strong>

                        ₹

                        {month.totalAmount.toFixed(

                          2

                        )}

                      </strong>

                    </div>

                    <div>

                      <small>

                        Items

                      </small>

                      <strong>

                        {month.purchaseCount}

                      </strong>

                    </div>

                  </div>

                </button>

                <div className="month-card-actions">

                  <button

                    type="button"

                    className="view-month-button"

                    onClick={() =>

                      setSelectedMonth(

                        month.monthIndex

                      )

                    }

                  >

                    View Purchases

                    <span>→</span>

                  </button>

                  <button

                    type="button"

                    className="pdf-button"

                    disabled={

                      month.purchaseCount === 0

                    }

                    onClick={(event) => {

                      event.stopPropagation()

                      handleDownloadPDF(

                        month

                      )

                    }}

                    title={

                      month.purchaseCount === 0

                        ? 'No purchases to download'

                        : `Download ${month.monthName} PDF`

                    }

                  >

                    📄 PDF

                  </button>

                </div>

              </div>

            )

          )}

        </div>

      ) : (

        /* MONTH DETAILS \*/

        <div className="month-details">

          <button

            type="button"

            className="back-to-months"

            onClick={() =>

              setSelectedMonth(null)

            }

          >

            ← Back to {selectedYear}

          </button>

          <div className="month-detail-header">

            <div className="month-detail-title">

              <span className="detail-icon">

                🛒

              </span>

              <div>

                <h2>

                  {selectedMonthData?.monthName}{' '}

                  {selectedYear}

                </h2>

                <p>

                  Purchases made during this month

                </p>

              </div>

            </div>

            <div className="month-summary">

              <div>

                <span>

                  Purchase Records

                </span>

                <strong>

                  {selectedMonthData?.purchaseCount || 0}

                </strong>

              </div>

              <div>

                <span>Total Quantity</span>

                <strong>

                  {formatQuantity(

                    selectedMonthData?.purchases.reduce(

                      (total, purchase) => total + Number(purchase.quantity || 0),

                      0

                    ) || 0

                  )}

                </strong>

              </div>

              <div>

                <span>

                  Total Spent

                </span>

                <strong>

                  ₹

                  {(

                    selectedMonthData?.totalAmount || 0

                  ).toFixed(2)}

                </strong>

              </div>

            </div>

          </div>

          {selectedMonthData?.purchases.length > 0 && (

            <button

              type="button"

              className="month-detail-pdf-button"

              onClick={() =>

                handleDownloadPDF(

                  selectedMonthData

                )

              }

            >

              📄 Download {selectedMonthData.monthName}{' '}

              {selectedYear} Purchase PDF

            </button>

          )}

          {selectedMonthData?.purchases.length === 0 ? (

            <div className="no-month-purchases">

              <div>

                🛒

              </div>

              <h3>

                No purchases in{' '}

                {selectedMonthData?.monthName}

              </h3>

              <p>

                No purchase records were found for this month.

              </p>

            </div>

          ) : (

            <div className="month-purchase-list">

              {selectedMonthData.purchases.map(

                (purchase) => (

                  <div

                    className="month-purchase-card"

                    key={purchase.id}

                  >

                    <div className="purchase-product-icon">

                      🛒

                    </div>

                    <div className="month-purchase-info">

                      <h3>

                        {purchase.product_name}

                      </h3>

                      <p>

                        {purchase.quantity}{' '}

                        {purchase.unit}

                        {' • '}

                        {formatDate(

                          purchase.purchase_date

                        )}

                      </p>

                    </div>

                    <div className="month-purchase-amount">

                      <span>

                        Amount Paid

                      </span>

                      <strong>

                        ₹

                        {Number(

                          purchase.total_price || 0

                        ).toFixed(2)}

                      </strong>

                    </div>

                  </div>

                )

              )}

            </div>

          )}

        </div>

      )}

    </div>

  )

}

// -----------------------------------

// DATE HELPER

// Handles YYYY-MM-DD without timezone

// shifting.

// -----------------------------------

function getDateParts(date) {

  if (!date) {

    return {

      year: null,

      month: null,

      day: null

    }

  }

  const value =

    String(date).split('T')[0]

  const parts =

    value.split('-')

  if (parts.length >= 3) {

    const year =

      Number(parts[0])

    const month =

      Number(parts[1]) - 1

    const day =

      Number(parts[2])

    if (

      Number.isFinite(year) &&

      Number.isFinite(month) &&

      Number.isFinite(day)

    ) {

      return {

        year,

        month,

        day

      }

    }

  }

  const parsed =

    new Date(date)

  if (

    Number.isNaN(

      parsed.getTime()

    )

  ) {

    return {

      year: null,

      month: null,

      day: null

    }

  }

  return {

    year: parsed.getFullYear(),

    month: parsed.getMonth(),

    day: parsed.getDate()

  }

}

// -----------------------------------

// PDF GENERATOR

// No npm package is required.

//

// Creates a simple valid PDF directly

// in the browser and downloads it.

// -----------------------------------

function createPurchasePDF(monthName, year, monthPurchases) {

  const groupedProducts = groupPurchases(monthPurchases)

  const totalSpent = monthPurchases.reduce(

    (total, purchase) => total + Number(purchase.total_price || 0),

    0

  )

  const reportData = {

    monthName,

    year,

    purchaseCount: monthPurchases.length,

    totalSpent,

    groupedProducts,

    purchases: monthPurchases

  }

  const pdfBytes = buildPurchaseReportPDF(reportData)

  const blob = new Blob([pdfBytes], { type: 'application/pdf' })

  const url = URL.createObjectURL(blob)

  const link = document.createElement('a')

  link.href = url

  link.download = `HomyCare_${monthName}_${year}_Purchase_Report.pdf`

  document.body.appendChild(link)

  link.click()

  link.remove()

  window.setTimeout(() => URL.revokeObjectURL(url), 1000)

}

function groupPurchases(

  purchases

) {

  const grouped = new Map()

  purchases.forEach(

    (purchase) => {

      const productName =

        String(

          purchase.product_name ||

          'Unknown Product'

        ).trim()

      const unit =

        String(

          purchase.unit ||

          ''

        ).trim()

      const key = `${productName.toLowerCase()}_${unit.toLowerCase()}`

      const quantity =

        Number(

          purchase.quantity || 0

        )

      const amount =

        Number(

          purchase.total_price || 0

        )

      if (!grouped.has(key)) {

        grouped.set(

          key,

          {

            productName,

            unit,

            totalQuantity:

              quantity,

            totalAmount:

              amount

          }

        )

      } else {

        const item =

          grouped.get(key)

        item.totalQuantity +=

          quantity

        item.totalAmount +=

          amount

      }

    }

  )

  return Array.from(

    grouped.values()

  ).sort(

    (a, b) =>

      a.productName.localeCompare(

        b.productName

      )

  )

}

// HOMYCARE BRANDED PDF REPORT BUILDER

// Creates a styled, multi-page PDF without an extra npm package.

// -----------------------------------

function buildPurchaseReportPDF(report) {

  const PAGE_WIDTH = 595

  const PAGE_HEIGHT = 842

  const GREEN = [0.08, 0.48, 0.29]

  const DARK_GREEN = [0.06, 0.30, 0.20]

  const LIGHT_GREEN = [0.91, 0.97, 0.93]

  const ORANGE = [0.96, 0.57, 0.18]

  const TEXT = [0.16, 0.22, 0.18]

  const MUTED = [0.39, 0.47, 0.42]

  const BORDER = [0.84, 0.90, 0.86]

  const pages = []

  let commands = []

  let y = 0

  const color = (value) => value.map((part) => Number(part).toFixed(3)).join(' ')

  const addText = (x, topY, value, size = 9, fill = TEXT, bold = false) => {

    const font = bold ? 'F2' : 'F1'

    commands.push(`BT /${font} ${size} Tf ${color(fill)} rg 1 0 0 1 ${x} ${topY} Tm (${escapePDFText(value)}) Tj ET`)

  }

  const addRect = (x, bottomY, width, height, fill, stroke = null) => {

    let command = `${color(fill)} rg ${x} ${bottomY} ${width} ${height} re f`

    if (stroke) command += ` ${color(stroke)} RG 0.7 w ${x} ${bottomY} ${width} ${height} re S`

    commands.push(command)

  }

  const addLine = (x1, y1, x2, y2, stroke = BORDER, thickness = 0.7) => {

    commands.push(`${color(stroke)} RG ${thickness} w ${x1} ${y1} m ${x2} ${y2} l S`)

  }

  const addFooter = (pageCommands, pageNumber) => {

    pageCommands.push(`q ${color(BORDER)} RG 0.6 w 40 42 m 555 42 l S Q`)

    pageCommands.push(`BT /F1 8 Tf ${color(MUTED)} rg 1 0 0 1 40 25 Tm (HomyCare - Smart Household Management) Tj ET`)

    pageCommands.push(`BT /F1 8 Tf ${color(MUTED)} rg 1 0 0 1 505 25 Tm (${pageNumber}) Tj ET`)

  }

  const beginPage = (firstPage = false) => {

    if (commands.length) pages.push(commands)

    commands = []

    if (firstPage) {

      addRect(0, 724, PAGE_WIDTH, 118, GREEN)

      addRect(40, 744, 5, 72, ORANGE)

      addText(58, 805, 'HomyCare', 25, [1, 1, 1], true)

      addText(59, 786, 'SMART HOUSEHOLD MANAGEMENT', 8, [0.88, 0.96, 0.90], true)

      addText(58, 756, `${report.monthName} ${report.year}  |  PURCHASE REPORT`, 12, [1, 1, 1], true)

      y = 695

    } else {

      addRect(0, 780, PAGE_WIDTH, 62, GREEN)

      addRect(40, 794, 4, 34, ORANGE)

      addText(55, 817, 'HomyCare', 17, [1, 1, 1], true)

      addText(55, 798, `${report.monthName} ${report.year} - PURCHASE REPORT`, 9, [1, 1, 1])

      y = 752

    }

  }

  const ensureSpace = (height) => {

    if (y - height < 62) beginPage(false)

  }

  const sectionTitle = (title) => {

    ensureSpace(32)

    addText(40, y, title.toUpperCase(), 11, DARK_GREEN, true)

    addRect(40, y - 7, 34, 2, ORANGE)

    y -= 27

  }

  const drawHeader = (columns) => {

    addRect(40, y - 20, 515, 24, LIGHT_GREEN)

    columns.forEach((column) => addText(column.x, y - 12, column.label, 8, DARK_GREEN, true))

    y -= 24

  }

  const drawRow = (values, columns, rowIndex) => {

    ensureSpace(22)

    if (rowIndex % 2 === 1) addRect(40, y - 19, 515, 20, [0.975, 0.988, 0.978])

    values.forEach((value, index) => addText(columns[index].x, y - 12, String(value), 8, TEXT))

    addLine(40, y - 20, 555, y - 20, BORDER, 0.45)

    y -= 20

  }

  beginPage(true)

  // Purchase summary cards

  addRect(40, y - 58, 248, 50, LIGHT_GREEN, BORDER)

  addRect(307, y - 58, 248, 50, [1, 0.97, 0.92], [0.96, 0.86, 0.72])

  addText(54, y - 27, 'PURCHASE RECORDS', 8, MUTED, true)

  addText(54, y - 48, String(report.purchaseCount), 17, DARK_GREEN, true)

  addText(321, y - 27, 'TOTAL SPENT', 8, MUTED, true)

  addText(321, y - 48, `Rs. ${Number(report.totalSpent).toFixed(2)}`, 16, GREEN, true)

  y -= 82

  sectionTitle('Product Summary')

  const productColumns = [

    { label: 'PRODUCT', x: 50 },

    { label: 'TOTAL QUANTITY', x: 340 },

    { label: 'AMOUNT', x: 475 }

  ]

  drawHeader(productColumns)

  report.groupedProducts.forEach((product, index) => {

    if (y - 22 < 62) {

      beginPage(false)

      sectionTitle('Product Summary (Continued)')

      drawHeader(productColumns)

    }

    const name = String(product.productName || 'Product')

    const shortName = name.length > 42 ? `${name.slice(0, 39)}...` : name

    drawRow(

      [shortName, `${formatQuantity(product.totalQuantity)} ${product.unit || ''}`.trim(), `Rs. ${Number(product.totalAmount || 0).toFixed(2)}`],

      productColumns,

      index

    )

  })

  y -= 20

  sectionTitle('Purchase Details')

  const detailColumns = [

    { label: 'DATE', x: 50 },

    { label: 'PRODUCT', x: 130 },

    { label: 'QUANTITY', x: 365 },

    { label: 'AMOUNT', x: 475 }

  ]

  drawHeader(detailColumns)

  report.purchases.forEach((purchase, index) => {

    if (y - 22 < 62) {

      beginPage(false)

      sectionTitle('Purchase Details (Continued)')

      drawHeader(detailColumns)

    }

    const parts = getDateParts(purchase.purchase_date)

    const dateText = parts.year

      ? `${String(parts.day).padStart(2, '0')}/${String(parts.month + 1).padStart(2, '0')}/${parts.year}`

      : '-'

    const name = String(purchase.product_name || 'Product')

    const shortName = name.length > 34 ? `${name.slice(0, 31)}...` : name

    drawRow(

      [dateText, shortName, `${formatQuantity(Number(purchase.quantity || 0))} ${purchase.unit || ''}`.trim(), `Rs. ${Number(purchase.total_price || 0).toFixed(2)}`],

      detailColumns,

      index

    )

  })

  y -= 12

  if (y - 44 < 62) beginPage(false)

  addRect(340, y - 38, 215, 34, LIGHT_GREEN, BORDER)

  addText(352, y - 17, 'TOTAL AMOUNT', 8, DARK_GREEN, true)

  addText(452, y - 29, `Rs. ${Number(report.totalSpent).toFixed(2)}`, 11, GREEN, true)

  pages.push(commands)

  pages.forEach((pageCommands, index) => addFooter(pageCommands, index + 1))

  // Assemble the PDF object tree.

  const objects = []

  objects.push('<< /Type /Catalog /Pages 2 0 R >>')

  const pageObjectStart = 3

  const regularFontObject = pageObjectStart + pages.length * 2

  const boldFontObject = regularFontObject + 1

  const pageRefs = pages.map((_, index) => `${pageObjectStart + index * 2} 0 R`).join(' ')

  objects.push(`<< /Type /Pages /Kids [${pageRefs}] /Count ${pages.length} >>`)

  pages.forEach((pageCommands, index) => {

    const pageObject = pageObjectStart + index * 2

    const contentObject = pageObject + 1

    const stream = pageCommands.join('\n')

    objects[pageObject - 1] =

      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] ` +

      `/Resources << /Font << /F1 ${regularFontObject} 0 R /F2 ${boldFontObject} 0 R >> >> ` +

      `/Contents ${contentObject} 0 R >>`

    objects[contentObject - 1] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`

  })

  objects[regularFontObject - 1] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'

  objects[boldFontObject - 1] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>'

  let pdf = '%PDF-1.4\n'

  const offsets = [0]

  objects.forEach((object, index) => {

    offsets.push(pdf.length)

    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`

  })

  const xrefPosition = pdf.length

  pdf += `xref\n0 ${objects.length + 1}\n`

  pdf += '0000000000 65535 f \n'

  for (let index = 1; index <= objects.length; index += 1) {

    pdf += `${String(offsets[index]).padStart(10, '0')} 00000 n \n`

  }

  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\n`

  pdf += `startxref\n${xrefPosition}\n%%EOF`

  return new TextEncoder().encode(pdf)

}

// PDF TEXT HELPERS

// -----------------------------------

function escapePDFText(text) {
  return String(text)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .replace(/[^\x20-\x7E]/g, '?')
}


function fitText(

  text,

  length

) {

  const value =

    String(text || '')

  if (value.length <= length) {

    return value.padEnd(

      length,

      ' '

    )

  }

  return (

    value.slice(

      0,

      length - 3

    ) +

    '...'

  )

}

function padLeft(

  text,

  length

) {

  return String(text)

    .padStart(

      length,

      ' '

    )

}

function formatQuantity(quantity) {

  const number = Number(quantity || 0)

  if (Number.isInteger(number)) return String(number)

  return number.toFixed(2).replace(/\.?0+$/, '')

}

function HomyCareDatePicker({ value, onChange, min, placeholder, allowClear = false }) {

  const [open, setOpen] = useState(false)

  const [viewDate, setViewDate] = useState(() => parseDateValue(value) || new Date())

  const pickerRef = useRef(null)

  useEffect(() => {

    if (value) {

      const parsed = parseDateValue(value)

      if (parsed) setViewDate(parsed)

    }

  }, [value])

  useEffect(() => {

    if (!open) return undefined

    const handleOutsideClick = (event) => {

      if (pickerRef.current && !pickerRef.current.contains(event.target)) setOpen(false)

    }

    const handleEscape = (event) => {

      if (event.key === 'Escape') setOpen(false)

    }

    document.addEventListener('mousedown', handleOutsideClick)

    document.addEventListener('touchstart', handleOutsideClick)

    document.addEventListener('keydown', handleEscape)

    return () => {

      document.removeEventListener('mousedown', handleOutsideClick)

      document.removeEventListener('touchstart', handleOutsideClick)

      document.removeEventListener('keydown', handleEscape)

    }

  }, [open])

  const year = viewDate.getFullYear()

  const month = viewDate.getMonth()

  const firstDay = new Date(year, month, 1).getDay()

  const daysInMonth = new Date(year, month + 1, 0).getDate()

  const calendarCells = Array.from({ length: 42 }, (_, index) => {

    const day = index - firstDay + 1

    if (day < 1 || day > daysInMonth) return null

    return new Date(year, month, day)

  })

  const minDate = min ? parseDateValue(min) : null

  const selectedDate = value ? parseDateValue(value) : null

  const today = new Date()

  today.setHours(0, 0, 0, 0)

  const formatValue = (date) => {

    const y = date.getFullYear()

    const m = String(date.getMonth() + 1).padStart(2, '0')

    const d = String(date.getDate()).padStart(2, '0')

    return `${y}-${m}-${d}`

  }

  const isSameDay = (a, b) => Boolean(a && b &&

    a.getFullYear() === b.getFullYear() &&

    a.getMonth() === b.getMonth() &&

    a.getDate() === b.getDate())

  const isDisabled = (date) => Boolean(minDate && date < minDate)

  const moveMonth = (amount) => setViewDate(new Date(year, month + amount, 1))

  const chooseDate = (date) => {

    if (isDisabled(date)) return

    onChange(formatValue(date))

    setOpen(false)

  }

  return (

    <div className="homy-date-picker" ref={pickerRef}>

      <button

        type="button"

        className={`homy-date-trigger${open ? ' is-open' : ''}${value ? ' has-value' : ''}`}

        onClick={() => setOpen((current) => !current)}

        aria-haspopup="dialog"

        aria-expanded={open}

      >

        <span className={value ? '' : 'homy-date-placeholder'}>

          {selectedDate

            ? selectedDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })

            : placeholder}

        </span>

        <span className="homy-date-trigger-icon" aria-hidden="true">▦</span>

      </button>

      {open && (

        <div className="homy-calendar-popover" role="dialog" aria-label="Choose date">

          <div className="homy-calendar-header">

            <button type="button" className="homy-calendar-month-year" onClick={() => setViewDate(new Date(today.getFullYear(), today.getMonth(), 1))}>

              <strong>{viewDate.toLocaleDateString('en-IN', { month: 'long' })}</strong>

              <span>{year}</span>

            </button>

            <div className="homy-calendar-nav">

              <button type="button" onClick={() => moveMonth(-1)} aria-label="Previous month">‹</button>

              <button type="button" onClick={() => moveMonth(1)} aria-label="Next month">›</button>

            </div>

          </div>

          <div className="homy-calendar-weekdays">

            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (

              <span key={day}>{day}</span>

            ))}

          </div>

          <div className="homy-calendar-days">

            {calendarCells.map((date, index) => date ? (

              <button

                type="button"

                key={formatValue(date)}

                className={[

                  'homy-calendar-day',

                  isSameDay(date, selectedDate) ? 'is-selected' : '',

                  isSameDay(date, today) ? 'is-today' : '',

                  isDisabled(date) ? 'is-disabled' : ''

                ].filter(Boolean).join(' ')}

                disabled={isDisabled(date)}

                onClick={() => chooseDate(date)}

              >

                {date.getDate()}

              </button>

            ) : <span key={`empty-${index}`} />)}

          </div>

          <div className="homy-calendar-footer">

            {allowClear ? (

              <button type="button" className="homy-calendar-text-action" onClick={() => { onChange(''); setOpen(false) }}>

                Clear

              </button>

            ) : <span className="homy-calendar-footer-note">Choose a purchase date</span>}

            <button type="button" className="homy-calendar-today" onClick={() => chooseDate(today)} disabled={isDisabled(today)}>

              Today

            </button>

          </div>

        </div>

      )}

    </div>

  )

}

function CustomUnitDropdown({ value, onChange }) {

  const [open, setOpen] = useState(false)

  const [activeIndex, setActiveIndex] = useState(0)

  const dropdownRef = useRef(null)

  const options = ['Kg', 'Gram', 'Litre', 'Packet', 'Piece', 'Bottle']

  useEffect(() => {

    if (!open) return undefined

    const handleOutsideClick = (event) => {

      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {

        setOpen(false)

      }

    }

    const handleEscape = (event) => {

      if (event.key === 'Escape') setOpen(false)

    }

    document.addEventListener('mousedown', handleOutsideClick)

    document.addEventListener('touchstart', handleOutsideClick)

    document.addEventListener('keydown', handleEscape)

    return () => {

      document.removeEventListener('mousedown', handleOutsideClick)

      document.removeEventListener('touchstart', handleOutsideClick)

      document.removeEventListener('keydown', handleEscape)

    }

  }, [open])

  const chooseOption = (option) => {

    onChange(option)

    setOpen(false)

  }

  const handleKeyDown = (event) => {

    if (event.key === 'ArrowDown') {

      event.preventDefault()

      if (!open) {

        setOpen(true)

        setActiveIndex(Math.max(0, options.indexOf(value)))

      } else {

        setActiveIndex((current) => (current + 1) % options.length)

      }

    } else if (event.key === 'ArrowUp') {

      event.preventDefault()

      if (!open) {

        setOpen(true)

        setActiveIndex(Math.max(0, options.indexOf(value)))

      } else {

        setActiveIndex((current) => (current - 1 + options.length) % options.length)

      }

    } else if (event.key === 'Enter' && open) {

      event.preventDefault()

      chooseOption(options[activeIndex])

    } else if (event.key === ' ' && !open) {

      event.preventDefault()

      setActiveIndex(Math.max(0, options.indexOf(value)))

      setOpen(true)

    }

  }

  return (

    <div className="homy-unit-select" ref={dropdownRef}>

      <button

        type="button"

        className={`homy-unit-trigger${open ? ' is-open' : ''}`}

        onClick={() => {

          setActiveIndex(Math.max(0, options.indexOf(value)))

          setOpen((current) => !current)

        }}

        onKeyDown={handleKeyDown}

        aria-haspopup="listbox"

        aria-expanded={open}

        aria-label="Select unit"

      >

        <span>{value}</span>

        <span className="homy-unit-chevron" aria-hidden="true">⌄</span>

      </button>

      {open && (

        <div className="homy-unit-options" role="listbox" aria-label="Unit options">

          {options.map((option, index) => (

            <button

              type="button"

              key={option}

              role="option"

              aria-selected={value === option}

              className={[

                'homy-unit-option',

                value === option ? 'is-selected' : '',

                activeIndex === index ? 'is-active' : ''

              ].filter(Boolean).join(' ')}

              onMouseEnter={() => setActiveIndex(index)}

              onClick={() => chooseOption(option)}

            >

              <span>{option}</span>

              {value === option && <span className="homy-unit-check" aria-hidden="true">✓</span>}

            </button>

          ))}

        </div>

      )}

    </div>

  )

}

function parseDateValue(value) {

  if (!value) return null

  const parts = String(value).slice(0, 10).split('-').map(Number)

  if (parts.length !== 3 || parts.some((part) => !Number.isFinite(part))) return null

  const [year, month, day] = parts

  if (!year || month < 1 || month > 12 || day < 1 || day > 31) return null

  return new Date(year, month - 1, day)

}

export default PurchaseTracking
