import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import API_URL from '../api'
import './AddProduct.css'

function CustomSelect({ id, label, value, options, onChange, placeholder, required = false }) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef(null)

  useEffect(() => {
    const closeOutside = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target)) setOpen(false)
    }
    const closeEscape = (event) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', closeOutside)
    document.addEventListener('touchstart', closeOutside)
    document.addEventListener('keydown', closeEscape)
    return () => {
      document.removeEventListener('mousedown', closeOutside)
      document.removeEventListener('touchstart', closeOutside)
      document.removeEventListener('keydown', closeEscape)
    }
  }, [])

  return (
    <div className="add-product-custom-select" ref={rootRef}>
      <button
        id={id}
        type="button"
        className={`add-product-select-trigger ${open ? 'is-open' : ''} ${!value ? 'is-placeholder' : ''}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-required={required}
        onClick={() => setOpen((current) => !current)}
      >
        <span>{value || placeholder || `Select ${label.toLowerCase()}`}</span>
        <span className="add-product-select-chevron" aria-hidden="true">⌄</span>
      </button>
      {open && (
        <div className="add-product-select-menu" role="listbox" aria-label={label}>
          {options.map((option) => {
            const optionValue = typeof option === 'string' ? option : option.value
            const optionLabel = typeof option === 'string' ? option : option.label
            return (
              <button
                type="button"
                role="option"
                aria-selected={value === optionValue}
                className={`add-product-select-option ${value === optionValue ? 'selected' : ''}`}
                key={optionValue}
                onClick={() => {
                  onChange(optionValue)
                  setOpen(false)
                }}
              >
                <span>{optionLabel}</span>
                {value === optionValue && <span aria-hidden="true">✓</span>}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

function CustomDatePicker({ id, value, onChange, min, placeholder = 'Select date' }) {
  const [open, setOpen] = useState(false)
  const initialDate = value ? new Date(`${value}T12:00:00`) : new Date()
  const [viewMonth, setViewMonth] = useState(new Date(initialDate.getFullYear(), initialDate.getMonth(), 1))
  const rootRef = useRef(null)

  useEffect(() => {
    if (value) {
      const date = new Date(`${value}T12:00:00`)
      setViewMonth(new Date(date.getFullYear(), date.getMonth(), 1))
    }
  }, [value])

  useEffect(() => {
    const closeOutside = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target)) setOpen(false)
    }
    const closeEscape = (event) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', closeOutside)
    document.addEventListener('touchstart', closeOutside)
    document.addEventListener('keydown', closeEscape)
    return () => {
      document.removeEventListener('mousedown', closeOutside)
      document.removeEventListener('touchstart', closeOutside)
      document.removeEventListener('keydown', closeEscape)
    }
  }, [])

  const year = viewMonth.getFullYear()
  const month = viewMonth.getMonth()
  const firstDay = new Date(year, month, 1).getDay()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const cells = [...Array(firstDay).fill(null), ...Array.from({ length: daysInMonth }, (_, index) => index + 1)]
  while (cells.length % 7) cells.push(null)
  const minDate = min ? new Date(`${min}T00:00:00`) : null
  const formatted = value
    ? new Date(`${value}T12:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
    : ''

  const changeMonth = (amount) => setViewMonth(new Date(year, month + amount, 1))
  const chooseDay = (day) => {
    const date = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    onChange(date)
    setOpen(false)
  }

  return (
    <div className="add-product-date-picker" ref={rootRef}>
      <button
        id={id}
        type="button"
        className={`add-product-date-trigger ${!value ? 'is-placeholder' : ''}`}
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        <span>{formatted || placeholder}</span>
        <span aria-hidden="true">▦</span>
      </button>
      {open && (
        <div className="add-product-calendar" role="dialog" aria-label="Choose date">
          <div className="add-product-calendar-header">
            <button type="button" onClick={() => changeMonth(-1)} aria-label="Previous month">‹</button>
            <strong>{viewMonth.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</strong>
            <button type="button" onClick={() => changeMonth(1)} aria-label="Next month">›</button>
          </div>
          <div className="add-product-calendar-grid">
            {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((day) => <span className="weekday" key={day}>{day}</span>)}
            {cells.map((day, index) => {
              if (!day) return <span className="empty-day" key={`empty-${index}`} />
              const date = new Date(year, month, day)
              const disabled = Boolean(minDate && date < minDate)
              const dateValue = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
              return (
                <button
                  type="button"
                  key={dateValue}
                  disabled={disabled}
                  className={value === dateValue ? 'selected' : ''}
                  onClick={() => chooseDay(day)}
                >{day}</button>
              )
            })}
          </div>
          <div className="add-product-calendar-footer">
            <button type="button" onClick={() => { onChange(''); setOpen(false) }}>Clear</button>
            <button type="button" onClick={() => setOpen(false)}>Close</button>
          </div>
        </div>
      )}
    </div>
  )
}

function AddProduct({ onSave, onClose, initialBarcode = '', initialProductName = '', onProductCreated }) {
  const [productName, setProductName] = useState(initialProductName || '')
  const [category, setCategory] = useState('')
  const [quantity, setQuantity] = useState('')
  const [unit, setUnit] = useState('Kg')
  const [price, setPrice] = useState('')
  // Price always means the total amount paid for the full quantity.
  const calculatedTotal = price !== '' && quantity !== '' && Number(quantity) > 0
    ? Number(price)
    : null
  const calculatedUnitPrice = price !== '' && quantity !== '' && Number(quantity) > 0
    ? Number(price) / Number(quantity)
    : null
  const [purchaseDate, setPurchaseDate] = useState('')
  const [expiryDate, setExpiryDate] = useState('')
  // Retained for compatibility with callers that may prefill a barcode.
  const [barcode, setBarcode] = useState('')
  const [imagePreview, setImagePreview] = useState('')
  const [selectedGalleryImage, setSelectedGalleryImage] = useState(null)
  const [galleryOpen, setGalleryOpen] = useState(false)
  const [galleryItems, setGalleryItems] = useState([])
  const [galleryLoading, setGalleryLoading] = useState(false)
  const [galleryError, setGalleryError] = useState('')
  const [gallerySearch, setGallerySearch] = useState('')
  const [saving, setSaving] = useState(false)
  const [showSaveConfirmation, setShowSaveConfirmation] = useState(false)

  const categories = [
    'Vegetables', 'Fruits', 'Grains & Staples', 'Dairy & Eggs',
    'Cooking Essentials', 'Bakery & Breakfast',
    'Packaged & Instant Food', 'Cleaning & Household',
    'Personal Care', 'Beverages', 'Other'
  ]

  const units = ['Kg', 'Gram', 'Litre', 'Packet', 'Piece', 'Bottle']

  useEffect(() => {
    if (initialBarcode) setBarcode(initialBarcode)
  }, [initialBarcode])

  // Allow another module (such as Meal Planner) to prefill the product name.
  useEffect(() => {
    if (initialProductName) setProductName(initialProductName)
  }, [initialProductName])

  useEffect(() => {
    const handleEscape = (event) => {
      if (event.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', handleEscape)
    return () => window.removeEventListener('keydown', handleEscape)
  }, [onClose])

  useEffect(() => {
    if (!showSaveConfirmation && !galleryOpen) return undefined
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = previousOverflow }
  }, [showSaveConfirmation, galleryOpen])

  // Load approved gallery images once so matching suggestions appear while typing.
  useEffect(() => {
    let active = true
    const loadSuggestions = async () => {
      try {
        const response = await fetch(`${API_URL}/product-image-gallery`, { credentials: 'include' })
        const data = await response.json()
        if (!response.ok) throw new Error(data.message || 'Unable to load product image gallery.')
        if (active) setGalleryItems(Array.isArray(data) ? data : (data.images || data.gallery || []))
      } catch (error) {
        console.warn('Product image suggestions could not be loaded:', error)
      }
    }
    loadSuggestions()
    return () => { active = false }
  }, [])

  const openGallery = async () => {
    setGalleryOpen(true)
    setGalleryLoading(true)
    setGalleryError('')
    try {
      const response = await fetch(`${API_URL}/product-image-gallery`, { credentials: 'include' })
      const data = await response.json()
      if (!response.ok) throw new Error(data.message || 'Unable to load product image gallery.')
      setGalleryItems(Array.isArray(data) ? data : (data.images || data.gallery || []))
    } catch (error) {
      console.error('Load product image gallery error:', error)
      setGalleryError(error.message || 'Unable to connect to the gallery.')
    } finally {
      setGalleryLoading(false)
    }
  }

  const chooseGalleryImage = (item) => {
    const selectedName = String(
      item?.product_name || item?.productName || item?.name || item?.title || ''
    ).trim()
    const selectedUrl = item?.image_url || item?.imageUrl || item?.url || ''

    if (!selectedUrl) {
      alert('The selected image has no valid image URL.')
      return
    }
    if (!selectedName) {
      console.error('Gallery item:', item)
      alert('Product name is missing from this gallery image.')
      return
    }

    setProductName(selectedName)
    setImagePreview(selectedUrl)
    setSelectedGalleryImage(item)

    const galleryCategory = String(item?.category || '').trim()
    const matchingCategory = categories.find(
      (entry) => entry.trim().toLowerCase() === galleryCategory.toLowerCase()
    )
    if (matchingCategory) setCategory(matchingCategory)

    setGalleryOpen(false)
    setGallerySearch('')
  }

  const resetForm = () => {
    setProductName('')
    setCategory('')
    setQuantity('')
    setUnit('Kg')
    setPrice('')
    setPurchaseDate('')
    setExpiryDate('')
    setBarcode('')
    setImagePreview('')
    setSelectedGalleryImage(null)
    setGalleryOpen(false)
    setGallerySearch('')
  }

  const handleSave = (event) => {
    event.preventDefault()

    if (!productName.trim() || !category || !quantity || Number(quantity) <= 0) {
      alert('Please enter a product name, category and valid quantity.')
      return
    }
    if (price !== '' && Number(price) < 0) {
      alert('Price cannot be negative.')
      return
    }
    if (purchaseDate && expiryDate && expiryDate < purchaseDate) {
      alert('Expiry date cannot be earlier than purchase date.')
      return
    }
    setShowSaveConfirmation(true)
  }

  const cancelSaveConfirmation = () => {
    if (saving) return
    setShowSaveConfirmation(false)
  }

  const saveProduct = async () => {
    if (saving) return

    const product = {
      productName: productName.trim(),
      category,
      quantity,
      unit,
      price,
      purchaseQuantity: quantity,
      purchaseUnit: unit,
      totalPurchaseAmount: calculatedTotal,
      pricePerUnit: calculatedUnitPrice,
      purchaseDate,
      expiryDate,
      barcode
    }

    setSaving(true)
    try {
      const response = await fetch(`${API_URL}/products`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(product)
      })
      const data = await response.json()

      if (!response.ok) {
        alert(data.message || 'Failed to add product.')
        return
      }

      let imageSaved = true
      const selectedImageUrl = selectedGalleryImage?.image_url ||
        selectedGalleryImage?.imageUrl || selectedGalleryImage?.url || ''

      if (selectedImageUrl && data.id) {
        try {
          const imageResponse = await fetch(`${API_URL}/products/${data.id}/image`, {
            method: 'PUT',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ image_url: selectedImageUrl })
          })
          const imageData = await imageResponse.json().catch(() => ({}))
          if (!imageResponse.ok) {
            imageSaved = false
            console.error('Product saved, but image could not be saved:', imageData)
          }
        } catch (imageError) {
          imageSaved = false
          console.error('Product saved, but image request failed:', imageError)
        }
      }

      window.dispatchEvent(new CustomEvent('productsUpdated'))
      window.dispatchEvent(new CustomEvent('purchaseUpdated'))
      window.dispatchEvent(new CustomEvent('productImagesUpdated'))

      if (typeof onProductCreated === 'function') {
        try {
          await onProductCreated(data, product)
        } catch (callbackError) {
          console.error('Product created, but follow-up refresh failed:', callbackError)
        }
      }

      if (selectedImageUrl && !imageSaved) {
        alert('Product saved successfully, but its image could not be saved. Please open Product Management and choose the image again.')
      } else {
        alert('Product added successfully!')
      }

      setShowSaveConfirmation(false)
      resetForm()
      onClose?.()
    } catch (error) {
      console.error('Error adding product:', error)
      alert('Unable to connect to the backend.')
    } finally {
      setSaving(false)
    }
  }

  const matchingImageSuggestions = productName.trim().length >= 2
    ? galleryItems.filter((item) => {
        const name = String(item.product_name || item.productName || item.name || item.title || '').toLowerCase()
        return name.includes(productName.trim().toLowerCase())
      }).slice(0, 6)
    : []

  const selectSuggestedImage = (item) => {
    const url = item.image_url || item.imageUrl || item.url || ''
    if (!url) return
    setImagePreview(url)
    setSelectedGalleryImage(item)
    const itemCategory = categories.find(
      (entry) => entry.toLowerCase() === String(item.category || '').trim().toLowerCase()
    )
    if (itemCategory) setCategory(itemCategory)
  }

  return (
    <div
      className="add-product-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose?.()
      }}
    >
      <section
        className="add-product-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-product-modal-title"
      >
        <div className="add-product-modal-grid">
          <div className="add-product-form-panel">
            <div className="modal-heading">
              <span className="modal-heading-icon">＋</span>
              <div>
                <h1 id="add-product-modal-title">Add Inventory</h1>
                <p>Add a household item to Home Needs</p>
              </div>
            </div>

            <form onSubmit={handleSave} className="add-product-form">
              <section className="add-product-section image-upload-section" aria-labelledby="product-image-heading">
                <div className="add-product-section-title">
                  <span className="add-product-section-icon" aria-hidden="true">▧</span>
                  <h2 id="product-image-heading">Product Image <span>(Optional)</span></h2>
                </div>

                <div className="add-product-image-picker-row">
                  <button
                    type="button"
                    className={`image-upload-box ${imagePreview ? 'has-image' : ''}`}
                    onClick={openGallery}
                    aria-label="Choose product image from gallery"
                  >
                    <span className="upload-icon" aria-hidden="true">▧</span>
                    <strong>{imagePreview ? 'Change Product Image' : 'Add Product Image'}</strong>
                    <span>(Optional)</span>
                    <small>Choose an approved image from the gallery</small>
                  </button>

                  {imagePreview && (
                    <div className="selected-gallery-image-preview">
                      <img src={imagePreview} alt="Selected product" />
                      <button
                        type="button"
                        className="selected-image-remove"
                        onClick={() => {
                          setImagePreview('')
                          setSelectedGalleryImage(null)
                        }}
                        aria-label="Remove selected image"
                      >×</button>
                      <button type="button" className="choose-gallery-again-button" onClick={openGallery}>
                        Change image
                      </button>
                    </div>
                  )}
                </div>
                {!imagePreview && (
                  <p className="add-product-image-hint">Matching approved images will appear when you type a product name.</p>
                )}
              </section>

              <section className="add-product-section" aria-labelledby="product-details-heading">
                <div className="add-product-section-title">
                  <span className="add-product-section-icon" aria-hidden="true">▣</span>
                  <h2 id="product-details-heading">Product Details</h2>
                </div>

                <div className="add-product-fields-grid">
                  <div className="modal-field add-product-field-full">
                    <label htmlFor="add-product-name">Product Name <span className="required-mark">*</span></label>
                    <input
                      id="add-product-name"
                      type="text"
                      placeholder="Enter product name"
                      value={productName}
                      onChange={(event) => {
                        setProductName(event.target.value)
                        if (selectedGalleryImage) {
                          setSelectedGalleryImage(null)
                          setImagePreview('')
                        }
                      }}
                      autoComplete="off"
                      required
                    />
                    {matchingImageSuggestions.length > 0 && (
                      <div className="add-product-image-suggestions" role="listbox" aria-label="Matching product images">
                        <p>Matching images from Admin Image Gallery</p>
                        <div className="add-product-image-suggestion-list">
                          {matchingImageSuggestions.map((item) => (
                            <button
                              type="button"
                              className="add-product-image-suggestion"
                              key={item.id ?? item.image_url ?? item.imageUrl}
                              onClick={() => selectSuggestedImage(item)}
                            >
                              <img src={item.image_url || item.imageUrl || item.url} alt="" loading="lazy" />
                              <span>
                                <strong>{item.product_name || item.productName || item.name || item.title}</strong>
                                <small>{item.category || 'Other'}</small>
                              </span>
                              <span className="suggestion-select">Select</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="modal-field add-product-field-full">
                    <label htmlFor="add-category">Category <span className="required-mark">*</span></label>
                    <CustomSelect
                      id="add-category"
                      label="Category"
                      value={category}
                      options={categories}
                      placeholder="Select category"
                      onChange={setCategory}
                      required
                    />
                  </div>

                  <div className="modal-field">
                    <label htmlFor="add-quantity">Quantity <span className="required-mark">*</span></label>
                    <input
                      id="add-quantity"
                      type="number"
                      min="0.01"
                      step="any"
                      placeholder="e.g., 5"
                      value={quantity}
                      onChange={(event) => setQuantity(event.target.value)}
                      required
                    />
                  </div>

                  <div className="modal-field">
                    <label htmlFor="add-unit">Unit <span className="required-mark">*</span></label>
                    <CustomSelect
                      id="add-unit"
                      label="Unit"
                      value={unit}
                      options={units}
                      onChange={(value) => { setUnit(value); setPrice('') }}
                      required
                    />
                  </div>
                </div>
              </section>

              <section className="add-product-section" aria-labelledby="purchase-information-heading">
                <div className="add-product-section-title">
                  <span className="add-product-section-icon" aria-hidden="true">🛒</span>
                  <h2 id="purchase-information-heading">Purchase Information</h2>
                </div>

                <div className="add-product-fields-grid">
                  <div className="modal-field add-product-field-full">
                    <label htmlFor="add-price">Total Purchase Amount (₹)</label>
                    <input
                      id="add-price"
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="e.g., 150.00"
                      value={price}
                      onChange={(event) => setPrice(event.target.value)}
                    />
                    <small className="add-product-field-hint">Enter the total amount paid for this quantity.</small>
                  </div>

                  <div className="modal-field">
                    <label htmlFor="add-purchase-date">Purchase Date</label>
                    <CustomDatePicker
                      id="add-purchase-date"
                      value={purchaseDate}
                      onChange={setPurchaseDate}
                      placeholder="Select purchase date"
                    />
                  </div>

                  <div className="modal-field">
                    <label htmlFor="add-expiry-date">Expiry Date <span className="optional-mark">(Optional)</span></label>
                    <CustomDatePicker
                      id="add-expiry-date"
                      value={expiryDate}
                      min={purchaseDate || undefined}
                      onChange={setExpiryDate}
                      placeholder="Select expiry date"
                    />
                  </div>
                </div>
              </section>

              <div className="modal-actions">
                <button type="submit" className="modal-save-button" disabled={saving}>
                  {saving ? 'Saving...' : '✓  Save Product'}
                </button>
                <button type="button" className="modal-reset-button" onClick={resetForm} disabled={saving}>
                  ↻  Reset to Default
                </button>
              </div>
            </form>
          </div>
        </div>
      </section>

      {showSaveConfirmation && createPortal(
        <div
          className="add-product-confirmation-overlay"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !saving) cancelSaveConfirmation()
          }}
        >
          <section
            className="add-product-confirmation-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-product-confirmation-title"
          >
            <div className="add-product-confirmation-icon" aria-hidden="true">✓</div>
            <h2 id="add-product-confirmation-title">Confirm Product Details</h2>
            <p className="add-product-confirmation-message">Please check the details before saving this product.</p>

            <div className="add-product-confirmation-summary">
              <div><span>Product</span><strong>{productName.trim() || '—'}</strong></div>
              <div><span>Category</span><strong>{category || '—'}</strong></div>
              <div><span>Quantity</span><strong>{quantity ? `${quantity} ${unit}` : '—'}</strong></div>
              <div>
                <span>Total purchase amount</span>
                <strong>{calculatedTotal !== null ? `₹${calculatedTotal.toFixed(2)}` : 'Not entered'}</strong>
              </div>
            </div>

            <div className="add-product-confirmation-actions">
              <button type="button" className="add-product-confirmation-cancel" onClick={cancelSaveConfirmation} disabled={saving}>Cancel</button>
              <button type="button" className="add-product-confirmation-save" onClick={saveProduct} disabled={saving}>
                {saving ? 'Saving...' : 'Save Product'}
              </button>
            </div>
          </section>
        </div>,
        document.body
      )}

      {galleryOpen && createPortal(
        <div className="product-gallery-overlay" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setGalleryOpen(false)
        }}>
          <section className="product-gallery-dialog" role="dialog" aria-modal="true" aria-labelledby="product-gallery-title">
            <div className="product-gallery-dialog-header">
              <div>
                <h2 id="product-gallery-title">Choose a product image</h2>
                <p>Select an approved image from your Home Needs gallery.</p>
              </div>
              <button type="button" className="product-gallery-close" onClick={() => setGalleryOpen(false)} aria-label="Close gallery">×</button>
            </div>

            <input
              className="product-gallery-search"
              type="search"
              placeholder="Search product or category…"
              value={gallerySearch}
              onChange={(event) => setGallerySearch(event.target.value)}
              aria-label="Search product image gallery"
            />

            {galleryLoading ? (
              <div className="product-gallery-status">Loading approved images…</div>
            ) : galleryError ? (
              <div className="product-gallery-error" role="alert">{galleryError}</div>
            ) : galleryItems.filter((item) => `${item.product_name || item.name || ''} ${item.category || ''}`.toLowerCase().includes(gallerySearch.trim().toLowerCase())).length === 0 ? (
              <div className="product-gallery-status">No matching approved images found.</div>
            ) : (
              <div className="product-gallery-grid">
                {galleryItems
                  .filter((item) => `${item.product_name || item.name || ''} ${item.category || ''}`.toLowerCase().includes(gallerySearch.trim().toLowerCase()))
                  .map((item) => (
                    <button type="button" className="product-gallery-option" key={item.id ?? item.image_url} onClick={() => chooseGalleryImage(item)}>
                      <span className="product-gallery-option-image">
                        <img src={item.image_url || item.imageUrl} alt={item.product_name || item.name || 'Product'} loading="lazy" />
                      </span>
                      <strong>{item.product_name || item.name || 'Unnamed product'}</strong>
                      <small>{item.category || 'Other'}</small>
                    </button>
                  ))}
              </div>
            )}
          </section>
        </div>,
        document.body
      )}
    </div>
  )
}

export default AddProduct
