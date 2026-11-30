
import { useCallback, useEffect, useMemo, useState } from 'react'
import API_URL from '../api'
import './AdminImageGallery.css'

const CATEGORIES = [
  'Groceries',
  'Grains & Staples',
  'Cooking Essentials',
  'Dairy & Eggs',
  'Fruits',
  'Vegetables',
  'Cleaning & Household',
  'Personal Care',
  'Beverages',
  'Other'
]

export default function AdminImageGallery() {
  const [gallery, setGallery] = useState([])
  const [productName, setProductName] = useState('')
  const [category, setCategory] = useState('Groceries')
  const [imageUrl, setImageUrl] = useState('')
  const [search, setSearch] = useState('')
  const [selectedGalleryCategory, setSelectedGalleryCategory] = useState('All')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [deletingId, setDeletingId] = useState(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  // Custom dropdown and confirmation popup states
  const [categoryOpen, setCategoryOpen] = useState(false)
  const [pendingAction, setPendingAction] = useState(null)

  const loadGallery = useCallback(async () => {
    setLoading(true)
    setError('')

    try {
      const response = await fetch(`${API_URL}/product-image-gallery`, {
        credentials: 'include'
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || 'Unable to load gallery')
      }

      setGallery(Array.isArray(data) ? data : [])
    } catch (err) {
      console.error('Load gallery error:', err)
      setError(err.message || 'Unable to connect to backend.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadGallery()
  }, [loadGallery])

  // Search first, then apply the selected category filter.
  const searchedGallery = useMemo(() => {
    const term = search.trim().toLowerCase()

    if (!term) return gallery

    return gallery.filter(item =>
      `${item.product_name || ''} ${item.category || ''}`
        .toLowerCase()
        .includes(term)
    )
  }, [gallery, search])

  const filteredGallery = useMemo(() => {
    if (selectedGalleryCategory === 'All') return searchedGallery

    return searchedGallery.filter(item => {
      const itemCategory = CATEGORIES.includes(item.category)
        ? item.category
        : 'Other'

      return itemCategory === selectedGalleryCategory
    })
  }, [searchedGallery, selectedGalleryCategory])

  // Counts are based on all approved gallery images, not only search results.
  const categoryCounts = useMemo(() => {
    const counts = { All: gallery.length }

    CATEGORIES.forEach(categoryName => {
      counts[categoryName] = 0
    })

    gallery.forEach(item => {
      const itemCategory = CATEGORIES.includes(item.category)
        ? item.category
        : 'Other'

      counts[itemCategory] += 1
    })

    return counts
  }, [gallery])

  // Open custom confirmation before adding
  function handleAddImage(event) {
    event.preventDefault()
    setError('')
    setMessage('')

    const name = productName.trim()
    const url = imageUrl.trim()

    if (!name || !url) {
      setError('Product name and image URL are required.')
      return
    }

    if (!/^https:\/\/\S+/i.test(url)) {
      setError('Please enter a direct HTTPS image URL.')
      return
    }

    setPendingAction({
      type: 'add',
      title: 'Add product image?',
      description: `Are you sure you want to add "${name}" to the shared product image gallery?`,
      buttonText: 'Yes, Add Image'
    })
  }

  async function confirmAddImage() {
    const name = productName.trim()
    const url = imageUrl.trim()

    setSaving(true)
    setPendingAction(null)
    setError('')
    setMessage('')

    try {
      const response = await fetch(`${API_URL}/product-image-gallery`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          product_name: name,
          category,
          image_url: url
        })
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || 'Failed to add image')
      }

      setProductName('')
      setImageUrl('')
      setCategory('Groceries')
      setMessage('Image added to the gallery successfully.')

      await loadGallery()
      window.dispatchEvent(new CustomEvent('productImagesUpdated'))
    } catch (err) {
      console.error(err)
      setError(err.message || 'Unable to add image.')
    } finally {
      setSaving(false)
    }
  }

  // Open custom confirmation before deleting
  function handleDeleteImage(item) {
    setError('')
    setMessage('')

    setPendingAction({
      type: 'delete',
      item,
      title: 'Delete product image?',
      description: `Are you sure you want to delete the gallery image for "${item.product_name}"? This removes it from the shared gallery and clears saved selections using this exact URL. Household products will not be deleted.`,
      buttonText: 'Yes, Delete Image'
    })
  }

  async function confirmDeleteImage(item) {
    setPendingAction(null)
    setDeletingId(item.id)
    setError('')
    setMessage('')

    try {
      const response = await fetch(
        `${API_URL}/product-image-gallery/${item.id}`,
        {
          method: 'DELETE',
          credentials: 'include'
        }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || 'Failed to delete image')
      }

      setGallery(current =>
        current.filter(image => image.id !== item.id)
      )

      setMessage(`"${item.product_name}" image deleted from the gallery.`)

      window.dispatchEvent(new CustomEvent('productImagesUpdated'))
    } catch (err) {
      console.error(err)
      setError(err.message || 'Unable to delete image.')
      await loadGallery()
    } finally {
      setDeletingId(null)
    }
  }

  function confirmPendingAction() {
    if (!pendingAction) return

    if (pendingAction.type === 'add') {
      confirmAddImage()
    } else if (pendingAction.type === 'delete') {
      confirmDeleteImage(pendingAction.item)
    }
  }

  return (
    <div className="admin-gallery-page">

      <section className="admin-gallery-hero">
        <div className="admin-gallery-hero-icon">🛡️</div>

        <div className="admin-gallery-hero-copy">
          <span className="admin-gallery-eyebrow">
            HOME NEEDS · ADMIN
          </span>
          <h1>Product Image Gallery</h1>
          <p>Manage approved images for all Home Needs users.</p>
        </div>

        <div className="admin-gallery-count">
          <strong>{gallery.length}</strong>
          <span>Approved images</span>
        </div>
      </section>

      <section className="admin-gallery-form-card">
        <div className="admin-gallery-section-heading">
          <div>
            <h2>Add a product image</h2>
            <p>Add an approved image that users can select in Products.</p>
          </div>

          <span className="admin-gallery-admin-pill">
            🔒 Admin only
          </span>
        </div>

        <form onSubmit={handleAddImage} className="admin-gallery-form">

          <div className="admin-gallery-field">
            <label htmlFor="gallery-product-name">
              Product name *
            </label>

            <input
              id="gallery-product-name"
              value={productName}
              onChange={e => setProductName(e.target.value)}
              placeholder="e.g. Basmati Rice"
              maxLength={150}
              required
            />
          </div>

          <div className="admin-gallery-field">
            <label id="gallery-category-label">
              Category *
            </label>

            <div className="admin-gallery-custom-select">
              <button
                type="button"
                className="admin-gallery-select-trigger"
                aria-labelledby="gallery-category-label"
                aria-haspopup="listbox"
                aria-expanded={categoryOpen}
                onClick={() => setCategoryOpen(open => !open)}
                onKeyDown={e => {
                  if (e.key === 'Escape') setCategoryOpen(false)
                }}
              >
                <span>{category}</span>
                <span className={`admin-gallery-select-arrow ${categoryOpen ? 'open' : ''}`}>
                  ▾
                </span>
              </button>

              {categoryOpen && (
                <div
                  className="admin-gallery-select-options"
                  role="listbox"
                  aria-label="Product category"
                >
                  {CATEGORIES.map(item => (
                    <button
                      type="button"
                      role="option"
                      aria-selected={category === item}
                      className={`admin-gallery-select-option ${
                        category === item ? 'selected' : ''
                      }`}
                      key={item}
                      onClick={() => {
                        setCategory(item)
                        setCategoryOpen(false)
                      }}
                    >
                      <span>{item}</span>
                      {category === item && <span>✓</span>}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="admin-gallery-field">
            <label htmlFor="gallery-image-url">
              Image URL *
            </label>

            <input
              id="gallery-image-url"
              type="url"
              value={imageUrl}
              onChange={e => setImageUrl(e.target.value)}
              placeholder="https://example.com/rice.jpg"
              required
            />

            <small>
              Use a direct HTTPS image link you have permission to use.
            </small>
          </div>

          {imageUrl.trim() && (
            <div className="admin-gallery-url-preview">
              <img
                src={imageUrl.trim()}
                alt="Image preview"
                onError={e => {
                  e.currentTarget.style.display = 'none'
                }}
                onLoad={e => {
                  e.currentTarget.style.display = 'block'
                }}
              />
            </div>
          )}

          <div className="admin-gallery-form-actions">
            <button
              type="button"
              className="admin-gallery-button secondary"
              disabled={saving}
              onClick={() => {
                setProductName('')
                setCategory('Groceries')
                setImageUrl('')
                setError('')
                setMessage('')
                setCategoryOpen(false)
              }}
            >
              Clear
            </button>

            <button
              type="submit"
              className="admin-gallery-button primary"
              disabled={saving}
            >
              {saving ? 'Adding…' : '+ Add to gallery'}
            </button>
          </div>
        </form>
      </section>

      {error && (
        <div className="admin-gallery-alert error" role="alert">
          {error}
        </div>
      )}

      {message && (
        <div className="admin-gallery-alert success" role="status">
          {message}
        </div>
      )}

      <section className="admin-gallery-list-card">
        <div className="admin-gallery-section-heading">
          <div>
            <h2>Approved images</h2>
            <p>Images currently available for users to select.</p>
          </div>

          <button
            className="admin-gallery-button secondary"
            type="button"
            onClick={loadGallery}
            disabled={loading}
          >
            {loading ? 'Loading…' : '↻ Refresh'}
          </button>
        </div>

        <div className="admin-gallery-search-wrap">
          <input
            type="search"
            aria-label="Search approved images"
            placeholder="Search product or category…"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>

        <div className="admin-gallery-category-filters" aria-label="Filter images by category">
          {['All', ...CATEGORIES].map(categoryName => (
            <button
              key={categoryName}
              type="button"
              className={`admin-gallery-category-filter ${
                selectedGalleryCategory === categoryName ? 'active' : ''
              }`}
              aria-pressed={selectedGalleryCategory === categoryName}
              onClick={() => setSelectedGalleryCategory(categoryName)}
            >
              <span>{categoryName}</span>
              <span className="admin-gallery-category-filter-count">
                {categoryCounts[categoryName] || 0}
              </span>
            </button>
          ))}
        </div>

        <div className="admin-gallery-products-heading">
          <h3>
            {selectedGalleryCategory === 'All'
              ? 'All approved images'
              : selectedGalleryCategory}
            {' '}({filteredGallery.length})
          </h3>
          <span>
            {selectedGalleryCategory === 'All'
              ? 'Browse all approved product images'
              : `Showing ${selectedGalleryCategory.toLowerCase()} images`}
          </span>
        </div>

        {loading ? (
          <div className="admin-gallery-empty">
            Loading approved images…
          </div>
        ) : filteredGallery.length === 0 ? (
          <div className="admin-gallery-empty">
            <strong>
              {search.trim()
                ? 'No matching images'
                : selectedGalleryCategory === 'All'
                  ? 'No approved images yet'
                  : `No ${selectedGalleryCategory.toLowerCase()} images yet`}
            </strong>
            <p>
              {search.trim()
                ? 'Try another search or category.'
                : 'Approved images added to this category will appear here.'}
            </p>
          </div>
        ) : (
          <div className="admin-gallery-grid">
            {filteredGallery.map(item => {
              const itemCategory = CATEGORIES.includes(item.category)
                ? item.category
                : 'Other'

              return (
                <article className="admin-gallery-card" key={item.id}>
                  <div className="admin-gallery-image-frame">
                    <img
                      src={item.image_url}
                      alt={item.product_name}
                      loading="lazy"
                      onError={e => {
                        e.currentTarget.style.display = 'none'
                        e.currentTarget.parentElement.classList.add('broken')
                      }}
                    />
                    <span>✓ Approved</span>
                  </div>

                  <div className="admin-gallery-details">
                    <h3>{item.product_name}</h3>
                    <p>{itemCategory}</p>

                    <div className="admin-gallery-actions">
                      <small>Available to users</small>
                      <button
                        type="button"
                        className="admin-gallery-delete"
                        disabled={deletingId === item.id}
                        onClick={() => handleDeleteImage(item)}
                        aria-label={`Delete image for ${item.product_name}`}
                      >
                        {deletingId === item.id ? 'Deleting…' : '🗑 Delete'}
                      </button>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </section>

      <p className="admin-gallery-security-note">
        🔒 Only an authorized admin can add or delete gallery images.
        Deleting a gallery image does not delete household products.
      </p>

      {/* Custom confirmation popup */}
      {pendingAction && (
        <div
          className="admin-gallery-modal-overlay"
          onMouseDown={e => {
            if (e.target === e.currentTarget) {
              setPendingAction(null)
            }
          }}
        >
          <div
            className="admin-gallery-confirm-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-gallery-confirm-title"
          >
            <div className="admin-gallery-confirm-icon">
              {pendingAction.type === 'add' ? '＋' : '🗑'}
            </div>

            <h2 id="admin-gallery-confirm-title">
              {pendingAction.title}
            </h2>

            <p>{pendingAction.description}</p>

            <div className="admin-gallery-confirm-actions">
              <button
                type="button"
                className="admin-gallery-confirm-cancel"
                onClick={() => setPendingAction(null)}
              >
                Cancel
              </button>

              <button
                type="button"
                className={`admin-gallery-confirm-submit ${
                  pendingAction.type === 'delete' ? 'delete' : ''
                }`}
                onClick={confirmPendingAction}
              >
                {pendingAction.buttonText}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  )
}
