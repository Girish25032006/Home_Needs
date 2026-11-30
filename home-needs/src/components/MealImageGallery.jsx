import { useEffect, useMemo, useState } from 'react'
import API_URL from '../api'
import './MealImageGallery.css'

const MEAL_CATEGORIES = ['Vegetarian', 'Non-Vegetarian', 'Snacks', 'Beverage']
const FILTER_CATEGORIES = [
  { value: 'All', label: 'All' },
  { value: 'Vegetarian', label: 'Vegetarian' },
  { value: 'Non-Vegetarian', label: 'Non-Vegetarian' },
  { value: 'Snacks', label: 'Snacks' },
  { value: 'Beverage', label: 'Beverages' }
]

// Keep older gallery records visible. Legacy Dessert/General and any
// unrecognized category are grouped under Snacks until they are recategorized.
function normalizeCategory(value) {
  return MEAL_CATEGORIES.includes(value) ? value : 'Snacks'
}

export default function MealImageGallery({
  selectionMode = false,
  onSelectImage,
  onClose
}) {
  const [images, setImages] = useState([])
  const [mealName, setMealName] = useState('')
  const [category, setCategory] = useState('Vegetarian')
  const [imageUrl, setImageUrl] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [deletingId, setDeletingId] = useState(null)
  const [message, setMessage] = useState('')
  const [messageType, setMessageType] = useState('success')
  const [search, setSearch] = useState('')
  const [showSearch, setShowSearch] = useState(false)
  const [selectedCategory, setSelectedCategory] = useState('All')
  const [categoryOpen, setCategoryOpen] = useState(false)
  const [pendingAction, setPendingAction] = useState(null)

  async function fetchImages() {
    setLoading(true)
    try {
      const response = await fetch(`${API_URL}/meal-image-gallery`, {
        credentials: 'include'
      })
      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || data.error || 'Unable to load gallery')
      }

      setImages(Array.isArray(data) ? data : data.images || data.gallery || [])
    } catch (error) {
      setMessage(error.message || 'Unable to load meal images.')
      setMessageType('error')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchImages()
  }, [])

  const searchedImages = useMemo(() => {
    const term = search.trim().toLowerCase()
    if (!term) return images

    return images.filter(image =>
      `${image.meal_name || image.mealName || image.name || ''} ${image.category || ''}`
        .toLowerCase()
        .includes(term)
    )
  }, [images, search])

  const filteredImages = useMemo(() => {
    if (selectedCategory === 'All') return searchedImages

    return searchedImages.filter(
      image => normalizeCategory(image.category) === selectedCategory
    )
  }, [searchedImages, selectedCategory])

  const categoryCounts = useMemo(() => {
    const counts = { All: images.length }

    MEAL_CATEGORIES.forEach(item => {
      counts[item] = 0
    })

    images.forEach(image => {
      counts[normalizeCategory(image.category)] += 1
    })

    return counts
  }, [images])

  function showStatus(text, type = 'success') {
    setMessage(text)
    setMessageType(type)
  }

  function handleAddImage(event) {
    event.preventDefault()
    setMessage('')

    const name = mealName.trim()
    const url = imageUrl.trim()

    if (!name || !url) {
      showStatus('Meal name and image URL are required.', 'error')
      return
    }

    if (!/^https:\/\/\S+/i.test(url)) {
      showStatus('Please enter a valid HTTPS image URL.', 'error')
      return
    }

    setPendingAction({
      type: 'add',
      title: 'Add this meal image?',
      description: `Are you sure you want to add "${name}" to the shared meal image gallery under ${category}?`,
      buttonText: 'Yes, Add Image'
    })
  }

  async function confirmAddImage() {
    const payload = {
      meal_name: mealName.trim(),
      category,
      image_url: imageUrl.trim()
    }

    setPendingAction(null)
    setSaving(true)
    setMessage('')

    try {
      const response = await fetch(`${API_URL}/meal-image-gallery`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      })
      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || data.error || 'Unable to add image')
      }

      setMealName('')
      setImageUrl('')
      setCategory('Vegetarian')
      setSelectedCategory(payload.category)
      showStatus('Meal image added successfully!')
      await fetchImages()
    } catch (error) {
      showStatus(error.message || 'Unable to add image.', 'error')
    } finally {
      setSaving(false)
    }
  }

  function handleDelete(image) {
    const name = image.meal_name || image.mealName || image.name || 'this meal'

    setPendingAction({
      type: 'delete',
      item: image,
      title: 'Remove this meal image?',
      description: `Are you sure you want to remove the shared gallery image for "${name}"? Saved meals and their ingredients will be preserved.`,
      buttonText: 'Yes, Remove Image'
    })
  }

  async function confirmDeleteImage(image) {
    setPendingAction(null)
    setDeletingId(image.id)
    setMessage('')

    try {
      const response = await fetch(`${API_URL}/meal-image-gallery/${image.id}`, {
        method: 'DELETE',
        credentials: 'include'
      })
      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || data.error || 'Unable to delete image')
      }

      setImages(current => current.filter(item => item.id !== image.id))
      showStatus('Gallery image removed. Saved meals and ingredients are preserved.')
    } catch (error) {
      showStatus(error.message || 'Unable to delete image.', 'error')
      await fetchImages()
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

  function getMealName(image) {
    return image.meal_name || image.mealName || image.name || 'Meal image'
  }

  function getImageUrl(image) {
    return image.image_url || image.imageUrl || image.url || ''
  }

  return (
    <div className={`meal-gallery-page ${selectionMode ? 'meal-gallery-selection-mode' : ''}`}>
      <header className="meal-gallery-header">
        <div>
          <h1>{selectionMode ? '🍽️ Choose a Meal Image' : '🍽️ Add Meal Image'}</h1>
          <p>
            {selectionMode
              ? 'Select an image to return to your new meal.'
              : 'Manage the shared image gallery for Home Needs meals.'}
          </p>
        </div>

        <div className="meal-gallery-header-actions">
          <span className="meal-gallery-count">{images.length} images</span>
          {selectionMode && (
            <button
              type="button"
              className="meal-gallery-back-button"
              onClick={onClose}
            >
              ← Back to Add Meal
            </button>
          )}
        </div>
      </header>

      {!selectionMode && (
        <form className="meal-gallery-form" onSubmit={handleAddImage}>
          <h2>➕ Add a Shared Meal Image</h2>

          <div className="meal-gallery-field">
            <label htmlFor="gallery-meal-name">Meal name *</label>
            <input
              id="gallery-meal-name"
              value={mealName}
              onChange={event => setMealName(event.target.value)}
              placeholder="Example: Masala Dosa"
              maxLength={150}
              required
            />
          </div>

          <div className="meal-gallery-field">
            <label id="gallery-meal-category-label">Category *</label>
            <div className="meal-gallery-custom-select">
              <button
                type="button"
                className="meal-gallery-select-trigger"
                aria-labelledby="gallery-meal-category-label"
                aria-haspopup="listbox"
                aria-expanded={categoryOpen}
                onClick={() => setCategoryOpen(open => !open)}
                onKeyDown={event => {
                  if (event.key === 'Escape') setCategoryOpen(false)
                }}
              >
                <span>{category}</span>
                <span className={`meal-gallery-select-arrow ${categoryOpen ? 'open' : ''}`}>
                  ▾
                </span>
              </button>

              {categoryOpen && (
                <div
                  className="meal-gallery-select-options"
                  role="listbox"
                  aria-label="Meal category"
                >
                  {MEAL_CATEGORIES.map(item => (
                    <button
                      key={item}
                      type="button"
                      role="option"
                      aria-selected={category === item}
                      className={`meal-gallery-select-option ${category === item ? 'selected' : ''}`}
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

          <div className="meal-gallery-field">
            <label htmlFor="gallery-meal-url">Image URL (HTTPS) *</label>
            <input
              id="gallery-meal-url"
              type="url"
              value={imageUrl}
              onChange={event => setImageUrl(event.target.value)}
              placeholder="https://example.com/meal.jpg"
              pattern="https://.*"
              required
            />
          </div>

          {imageUrl.startsWith('https://') && (
            <img
              className="meal-gallery-preview"
              src={imageUrl}
              alt="Meal preview"
              onError={event => {
                event.currentTarget.style.display = 'none'
              }}
              onLoad={event => {
                event.currentTarget.style.display = 'block'
              }}
            />
          )}

          <button type="submit" disabled={saving}>
            {saving ? 'Adding image...' : 'Add to Shared Gallery'}
          </button>

          {message && (
            <p className={`meal-gallery-message ${messageType}`} role="status">
              {message}
            </p>
          )}
        </form>
      )}

      <section className="meal-gallery-list">
        <div className="meal-gallery-list-heading">
          <div>
            <h2>{selectionMode ? 'Select an Image' : 'Shared Meal Images'}</h2>
            <p className="meal-gallery-subtitle">
              {selectionMode
                ? 'Choose a meal image from the approved categories.'
                : 'Browse approved meal images by category.'}
            </p>
          </div>

          <div className="meal-gallery-search">
            <button
              type="button"
              className="meal-gallery-search-toggle"
              aria-expanded={showSearch}
              onClick={() => {
                setShowSearch(previous => {
                  if (previous) setSearch('')
                  return !previous
                })
              }}
            >
              {showSearch ? '✕ Hide Search' : '🔍 Search Meals'}
            </button>

            {showSearch && (
              <input
                type="search"
                value={search}
                onChange={event => setSearch(event.target.value)}
                placeholder="Search meals..."
                aria-label="Search meal images"
                autoFocus
              />
            )}
          </div>
        </div>

        <div className="meal-gallery-category-filters" aria-label="Filter meal images by category">
          {FILTER_CATEGORIES.map(item => (
            <button
              key={item.value}
              type="button"
              className={`meal-gallery-category-filter ${selectedCategory === item.value ? 'active' : ''}`}
              aria-pressed={selectedCategory === item.value}
              onClick={() => setSelectedCategory(item.value)}
            >
              <span>{item.label}</span>
              <span className="meal-gallery-filter-count">
                {categoryCounts[item.value] || 0}
              </span>
            </button>
          ))}
        </div>

        <div className="meal-gallery-results-heading">
          <h3>
            {selectedCategory === 'All'
              ? 'All Meal Images'
              : selectedCategory === 'Beverage'
                ? 'Beverages'
                : selectedCategory}
            {' '}({filteredImages.length})
          </h3>
          <span>
            {selectedCategory === 'All'
              ? 'All approved meal images'
              : `Showing ${selectedCategory === 'Beverage' ? 'beverage' : selectedCategory.toLowerCase()} images`}
          </span>
        </div>

        {loading ? (
          <p className="meal-gallery-empty">Loading gallery...</p>
        ) : filteredImages.length === 0 ? (
          <div className="meal-gallery-empty">
            <strong>
              {images.length === 0
                ? 'No meal images yet'
                : search.trim()
                  ? 'No images match your search'
                  : `No ${selectedCategory === 'Beverage' ? 'beverage' : selectedCategory.toLowerCase()} images yet`}
            </strong>
            <p>
              {images.length === 0
                ? 'Add your first shared meal image using the form above.'
                : 'Try another category or search term.'}
            </p>
          </div>
        ) : (
          <div className="meal-gallery-grid">
            {filteredImages.map(image => {
              const mealNameText = getMealName(image)
              const imageCategory = normalizeCategory(image.category)
              const imageUrlValue = getImageUrl(image)

              return (
                <article className="meal-gallery-card" key={image.id || imageUrlValue}>
                  <img
                    src={imageUrlValue}
                    alt={mealNameText}
                    loading="lazy"
                    onError={event => {
                      event.currentTarget.classList.add('image-unavailable')
                    }}
                  />

                  <div className="meal-gallery-card-content">
                    <h3>{mealNameText}</h3>
                    <span>{imageCategory === 'Beverage' ? 'Beverages' : imageCategory}</span>

                    {selectionMode ? (
                      <button
                        type="button"
                        className="meal-gallery-select-button"
                        onClick={() => {
                          onSelectImage?.(image)
                          onClose?.()
                        }}
                      >
                        ✓ Select This Image
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="meal-gallery-delete-button"
                        disabled={deletingId === image.id}
                        onClick={() => handleDelete(image)}
                      >
                        {deletingId === image.id ? 'Removing...' : '🗑️ Remove Image'}
                      </button>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
        )}

        {selectionMode && message && (
          <p className={`meal-gallery-message ${messageType}`} role="alert">
            {message}
          </p>
        )}
      </section>

      {pendingAction && (
        <div
          className="meal-gallery-modal-overlay"
          onMouseDown={event => {
            if (event.target === event.currentTarget) setPendingAction(null)
          }}
        >
          <div
            className="meal-gallery-confirm-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="meal-gallery-confirm-title"
          >
            <div className={`meal-gallery-confirm-icon ${pendingAction.type}`}>
              {pendingAction.type === 'add' ? '＋' : '×'}
            </div>

            <h2 id="meal-gallery-confirm-title">{pendingAction.title}</h2>
            <p>{pendingAction.description}</p>

            <div className="meal-gallery-confirm-actions">
              <button
                type="button"
                className="meal-gallery-confirm-cancel"
                onClick={() => setPendingAction(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className={`meal-gallery-confirm-submit ${pendingAction.type === 'delete' ? 'delete' : ''}`}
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
