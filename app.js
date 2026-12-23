import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js"; // Listens for auth state changes to toggle admin controls
import { // Import Firestore functions for reading, updating, and deleting posts
  collection, // References the "posts" collection
  getDocs, // Fetches documents from Firestore
  doc, // Targets a single post document by ID
  updateDoc, // Updates fields on an existing post document
  deleteDoc, // Deletes a post document from Firestore
  query, // Builds an ordered Firestore query
  orderBy, // Sorts documents by timestamp
  serverTimestamp // Sets a server timestamp when a post is updated
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js"; // Firestore v11.6.0 ESM module
import { auth, db, ADMIN_UID } from "./firebase-config.js"; // Imports Firebase Auth, Firestore DB, and authorized admin UID

const themeButtons = document.querySelectorAll(".theme-btn"); // Light, Dark, and Reader theme buttons
const brandLink = document.getElementById("brand-link"); // Brand link in the header
const homeBtn = document.getElementById("home-btn"); // Home button that returns to the post feed
const lastViewedBtn = document.getElementById("last-viewed-btn"); // Button to reopen the last read article
const categoryNav = document.getElementById("category-nav"); // Container for category filter pills

const heroSection = document.getElementById("hero-section"); // Top hero banner and search section
const searchInput = document.getElementById("search-input"); // Live search input field
const clearSearchBtn = document.getElementById("clear-search-btn"); // Button to clear the search query
const postsGrid = document.getElementById("posts-grid"); // Container for blog post cards

const articleReader = document.getElementById("article-reader"); // Full article reading view container
const backBtn = document.getElementById("back-btn"); // Button to return from reader view to feed
const readerCategory = document.getElementById("reader-category"); // Category badge in article reader
const readerTitle = document.getElementById("reader-title"); // Heading in article reader
const readerMeta = document.getElementById("reader-meta"); // Publish date and read-time line in reader
const readerAdminActions = document.getElementById("reader-admin-actions"); // Admin Edit/Delete action bar in reader
const readerImage = document.getElementById("reader-image"); // Cover image element in article reader
const readerBody = document.getElementById("reader-body"); // Paragraph container in article reader

const infoPanel = document.getElementById("info-panel"); // Static info/legal panel container
const closeInfoBtn = document.getElementById("close-info-btn"); // Button to return from info panel to feed
const infoTitle = document.getElementById("info-title"); // Heading inside info panel
const infoContent = document.getElementById("info-content"); // Paragraph container inside info panel
const footerPageButtons = document.querySelectorAll(".footer-link-btn[data-page]"); // Footer buttons that open info pages

const readerEditDialog = document.getElementById("reader-edit-dialog"); // Optional multi-line edit <dialog> modal
const readerEditForm = document.getElementById("reader-edit-form"); // Form inside the edit modal
const readerEditId = document.getElementById("reader-edit-id"); // Hidden post ID input inside modal
const readerEditTitle = document.getElementById("reader-edit-title"); // Title input inside modal
const readerEditCategory = document.getElementById("reader-edit-category"); // Category input inside modal
const readerEditImageUrl = document.getElementById("reader-edit-image-url"); // Cover image URL input inside modal
const readerEditPreviewWrap = document.getElementById("reader-edit-preview-wrap"); // Preview wrapper inside modal
const readerEditPreviewImg = document.getElementById("reader-edit-preview-img"); // Preview <img> inside modal
const readerClearImgBtn = document.getElementById("reader-clear-img-btn"); // Remove image button inside modal
const readerEditContent = document.getElementById("reader-edit-content"); // Multi-line body textarea inside modal
const readerEditWordCount = document.getElementById("reader-edit-word-count"); // Live word/read-time label in modal
const readerSaveEditBtn = document.getElementById("reader-save-edit-btn"); // Save Changes button in modal
const readerCloseEditBtn = document.getElementById("reader-close-edit-btn"); // Close button in modal header
const readerCancelEditBtn = document.getElementById("reader-cancel-edit-btn"); // Cancel button in modal footer
const readerEditMsg = document.getElementById("reader-edit-msg"); // Status or validation text in modal

const LAST_VIEWED_KEY = "blogs129-last-viewed-id"; // localStorage key for the last opened post ID
let posts = []; // Stores fetched blog posts
let selectedCategory = "All"; // Currently selected category filter
let currentOpenPostId = null; // ID of the article currently open in reader view
let isAdminSignedIn = false; // Tracks whether current user is ADMIN_UID

const INFO_PAGES = { // Static copy for footer informational views
  about: { // About view definition
    title: "About Daily Blog", // About heading
    paragraphs: [ // About paragraphs
      "Daily Blog shares practical guides, updates, and written notes in a clean, distraction-free reading layout.", // First paragraph
      "Switch between Light, Dark, and warm Reader mode anytime from the top bar." // Second paragraph
    ]
  },
  contact: { // Contact view definition
    title: "Contact", // Contact heading
    paragraphs: [ // Contact paragraphs
      "Have feedback, corrections, or topic ideas? Reach out through our admin studio or site contact channels." // Contact note
    ]
  },
  privacy: { // Privacy view definition
    title: "Privacy Policy", // Privacy heading
    paragraphs: [ // Privacy paragraphs
      "We store UI preferences such as your chosen display theme and last viewed article ID locally in your browser.", // Local storage note
      "Public blog posts are read from Cloud Firestore without requiring visitor sign-in." // Public read note
    ]
  },
  terms: { // Terms view definition
    title: "Terms of Service", // Terms heading
    paragraphs: [ // Terms paragraphs
      "Articles and guides are provided for informational purposes. Please do not copy or republish full posts without permission." // Usage note
    ]
  },
  disclaimer: { // Disclaimer view definition
    title: "Disclaimer", // Disclaimer heading
    paragraphs: [ // Disclaimer paragraphs
      "Content published on this site reflects the author's notes and research at the time of writing and may be updated without notice." // Accuracy note
    ]
  }
};

function applyTheme(theme) { // Applies and persists the selected display theme
  const valid = ["light", "dark", "reader"].includes(theme) ? theme : "light"; // Ensures only supported themes are applied
  document.body.setAttribute("data-theme", valid); // Sets data-theme on <body> for CSS selectors
  localStorage.setItem("blog-theme", valid); // Saves selected theme to localStorage
  themeButtons.forEach((btn) => { // Updates visual and accessibility state on theme buttons
    const active = btn.dataset.theme === valid; // True if button matches active theme
    btn.classList.toggle("active", active); // Toggles .active class
    btn.setAttribute("aria-pressed", String(active)); // Sets aria-pressed state
  });
}

themeButtons.forEach((btn) => { // Attaches click handlers to theme buttons
  btn.addEventListener("click", () => applyTheme(btn.dataset.theme)); // Switches theme on click
});
applyTheme(localStorage.getItem("blog-theme") || "light"); // Initializes theme on page load

function isSafeHttpUrl(url = "") { // Allows only http:// and https:// URLs
  if (!url) return false; // Rejects empty URLs for image rendering
  try { // Parses URL safely
    const parsed = new URL(url); // Creates URL object
    return parsed.protocol === "https:" || parsed.protocol === "http:"; // Blocks non-HTTP schemes
  } catch { // Handles malformed URLs
    return false; // Returns false on parse error
  }
}

function getPostParagraphs(post) { // Normalizes post body into an array of paragraphs
  if (Array.isArray(post.paragraphs) && post.paragraphs.length > 0) { // Uses pre-split paragraphs array if present
    return post.paragraphs; // Returns paragraphs array
  }
  return String(post.content || "") // Splits raw content string into paragraphs
    .split(/\n\s*\n/) // Splits on blank lines
    .map((p) => p.trim()) // Trims whitespace around each paragraph
    .filter(Boolean); // Removes empty entries
}

function getReadTimeMinutes(post) { // Calculates estimated reading time in minutes
  const words = getPostParagraphs(post).join(" ").trim().split(/\s+/).filter(Boolean).length; // Counts total words
  return Math.max(1, Math.ceil(words / 200)); // At least 1 minute at ~200 words per minute
}

function formatPostDate(post) { // Formats Firestore timestamp or fallback date label
  if (post.createdAt && typeof post.createdAt.toDate === "function") { // Checks for Firestore Timestamp instance
    return post.createdAt.toDate().toLocaleDateString(undefined, { // Formats date using locale settings
      year: "numeric", // 4-digit year
      month: "short", // Abbreviated month name
      day: "numeric" // Numeric day
    });
  }
  return post.date || "Recent"; // Fallback date text
}

function getPostExcerpt(post, maxLen = 150) { // Builds a short summary for post cards
  if (post.summary) return post.summary; // Uses explicit summary field when provided
  const text = getPostParagraphs(post).join(" "); // Flattens paragraphs into preview text
  return text.length > maxLen ? `${text.slice(0, maxLen).trim()}...` : text; // Truncates long text with ellipsis
}

function updateEditWordCount() { // Refreshes word count and read time inside edit modal
  if (!readerEditContent || !readerEditWordCount) return; // Exits safely if modal elements are absent
  const text = readerEditContent.value.trim(); // Trims editor content
  const words = text ? text.split(/\s+/).length : 0; // Counts words
  const mins = Math.max(1, Math.ceil(words / 200)); // Estimates reading minutes
  readerEditWordCount.textContent = `${words} ${words === 1 ? "word" : "words"} · ${mins} min read`; // Updates readout text
}

function syncEditImagePreview(url) { // Shows or hides cover image preview inside edit modal
  if (!readerEditPreviewWrap || !readerEditPreviewImg) return; // Exits safely if preview elements are absent
  const cleanUrl = (url || "").trim(); // Trims URL input
  if (!cleanUrl || !isSafeHttpUrl(cleanUrl)) { // Hides preview if empty or unsafe URL
    readerEditPreviewImg.src = ""; // Clears image src
    readerEditPreviewWrap.classList.add("hidden"); // Hides preview box
    return; // Exits early
  }
  readerEditPreviewImg.src = cleanUrl; // Sets preview image URL
  readerEditPreviewWrap.classList.remove("hidden"); // Shows preview box
}

function closeEditModal() { // Closes the edit modal and clears temporary state
  if (!readerEditDialog) return; // Exits safely if dialog is absent
  if (readerEditMsg) readerEditMsg.textContent = ""; // Clears modal status text
  if (readerEditPreviewImg) readerEditPreviewImg.src = ""; // Clears preview image
  readerEditDialog.close(); // Closes native <dialog>
}

function openEditModal(post) { // Opens multi-line edit modal populated with post data
  if (!isAdminSignedIn) return; // Blocks non-admin users
  if (!readerEditDialog || typeof readerEditDialog.showModal !== "function") { // Fallback if <dialog> is not on page
    window.alert("Edit modal is not available on this page."); // Informative fallback alert
    return; // Stops modal open
  }

  readerEditId.value = post.id; // Stores Firestore document ID
  readerEditTitle.value = post.title || ""; // Populates title input
  readerEditCategory.value = post.category || "General"; // Populates category input
  if (readerEditImageUrl) readerEditImageUrl.value = post.imageUrl || ""; // Populates image URL input if present
  readerEditContent.value = getPostParagraphs(post).join("\n\n"); // Populates multi-line content textarea
  if (readerEditMsg) readerEditMsg.textContent = ""; // Clears prior feedback text
  syncEditImagePreview(post.imageUrl || ""); // Updates cover preview
  updateEditWordCount(); // Updates word count display
  readerEditDialog.showModal(); // Displays modal dialog
}

function showFeedView() { // Switches main area back to the blog post grid
  currentOpenPostId = null; // Clears active article ID
  heroSection.classList.remove("hidden"); // Shows hero and search section
  postsGrid.classList.remove("hidden"); // Shows post cards grid
  articleReader.classList.add("hidden"); // Hides article reader
  infoPanel.classList.add("hidden"); // Hides info panel
  readerImage.src = ""; // Clears reader image source
  readerImage.classList.add("hidden"); // Hides reader image
  homeBtn.classList.add("active"); // Highlights Home button
}

function syncLastViewedButton() { // Toggles Last Viewed button based on whether saved post still exists
  const savedId = localStorage.getItem(LAST_VIEWED_KEY); // Reads saved post ID
  const exists = savedId && posts.some((p) => p.id === savedId); // Verifies post is still in feed
  lastViewedBtn.classList.toggle("hidden", !exists); // Shows button only when post exists
}

async function deletePostFromBlog(post) { // Deletes a post document after confirmation
  if (!isAdminSignedIn) return; // Requires admin privileges

  const confirmed = window.confirm(`Delete "${post.title || "Untitled"}" permanently?`); // Prompts for delete confirmation
  if (!confirmed) return; // Cancels if user declines

  try { // Deletes Firestore post by ID
    await deleteDoc(doc(db, "posts", post.id)); // Removes document from "posts" collection
    if (localStorage.getItem(LAST_VIEWED_KEY) === post.id) { // Clears saved Last Viewed ID if deleted
      localStorage.removeItem(LAST_VIEWED_KEY); // Removes stale ID from localStorage
    }
    await loadPosts(); // Reloads feed posts
    if (currentOpenPostId === post.id) { // Returns to feed if currently viewing deleted post
      showFeedView(); // Shows feed
    }
  } catch (err) { // Handles Firestore delete error
    console.error("Delete failed:", err); // Logs error to console
    window.alert(`Delete failed: ${err.code || err.message}`); // Alerts user with error details
  }
}

function buildAdminButtons(post) { // Builds Edit and Delete buttons for signed-in admin
  const wrap = document.createElement("div"); // Buttons container
  wrap.className = "actions"; // Applies action group layout
  wrap.style.marginTop = "8px"; // Adds top spacing

  const editBtn = document.createElement("button"); // Edit button
  editBtn.type = "button"; // Non-submit button
  editBtn.className = "nav-btn"; // Applies button styling
  editBtn.textContent = "Edit"; // Sets button text
  editBtn.addEventListener("click", (e) => { // Edit click handler
    e.stopPropagation(); // Prevents card click when clicking Edit on a post card
    openEditModal(post); // Opens multi-line edit modal
  });

  const delBtn = document.createElement("button"); // Delete button
  delBtn.type = "button"; // Non-submit button
  delBtn.className = "clear-search-btn"; // Applies secondary button styling
  delBtn.textContent = "Delete"; // Sets button text
  delBtn.addEventListener("click", (e) => { // Delete click handler
    e.stopPropagation(); // Prevents card click when clicking Delete on a post card
    deletePostFromBlog(post); // Runs delete workflow
  });

  wrap.append(editBtn, delBtn); // Appends Edit and Delete buttons
  return wrap; // Returns wrapper element
}

function openArticle(post) { // Opens a single post inside #article-reader
  currentOpenPostId = post.id; // Tracks currently open post ID
  localStorage.setItem(LAST_VIEWED_KEY, post.id); // Saves post ID as Last Viewed
  syncLastViewedButton(); // Updates Last Viewed button visibility

  heroSection.classList.add("hidden"); // Hides hero section
  postsGrid.classList.add("hidden"); // Hides post grid
  infoPanel.classList.add("hidden"); // Hides info panel
  articleReader.classList.remove("hidden"); // Shows article reader
  homeBtn.classList.remove("active"); // Removes active highlight from Home button

  readerCategory.textContent = post.category || "General"; // Sets category badge text
  readerTitle.textContent = post.title || "Untitled Post"; // Sets article title
  readerMeta.textContent = `${formatPostDate(post)} · ${getReadTimeMinutes(post)} min read`; // Sets date and read time

  if (post.imageUrl && isSafeHttpUrl(post.imageUrl)) { // Displays cover image when valid URL exists
    readerImage.src = post.imageUrl; // Sets image URL
    readerImage.alt = post.title || "Article cover image"; // Sets accessible alt text
    readerImage.classList.remove("hidden"); // Shows image element
  } else { // Hides image when missing or invalid
    readerImage.src = ""; // Clears image URL
    readerImage.classList.add("hidden"); // Hides image element
  }

  readerBody.innerHTML = ""; // Clears previous article paragraphs
  getPostParagraphs(post).forEach((para) => { // Renders each paragraph as a <p> element
    const p = document.createElement("p"); // Paragraph element
    p.textContent = para; // Sets paragraph text safely
    readerBody.appendChild(p); // Appends paragraph to reader body
  });

  readerAdminActions.innerHTML = ""; // Clears previous admin action buttons
  if (isAdminSignedIn) { // Shows Edit/Delete inside reader for signed-in admin
    readerAdminActions.classList.remove("hidden"); // Shows admin action container
    readerAdminActions.appendChild(buildAdminButtons(post)); // Adds Edit and Delete buttons
  } else { // Hides admin actions for non-admin visitors
    readerAdminActions.classList.add("hidden"); // Hides admin action container
  }

  window.scrollTo({ top: 0, behavior: "smooth" }); // Scrolls smoothly to top of article
}

function openInfoPage(pageKey) { // Renders a static informational page inside #info-panel
  const page = INFO_PAGES[pageKey]; // Looks up page object by key
  if (!page) return; // Exits if page key is unknown

  currentOpenPostId = null; // Clears open post ID
  heroSection.classList.add("hidden"); // Hides hero section
  postsGrid.classList.add("hidden"); // Hides post grid
  articleReader.classList.add("hidden"); // Hides article reader
  infoPanel.classList.remove("hidden"); // Shows info panel
  homeBtn.classList.remove("active"); // Deactivates Home button highlight

  infoTitle.textContent = page.title; // Sets info panel heading
  infoContent.innerHTML = ""; // Clears previous paragraphs
  page.paragraphs.forEach((text) => { // Creates paragraphs for info page copy
    const p = document.createElement("p"); // Paragraph element
    p.textContent = text; // Sets paragraph text safely
    infoContent.appendChild(p); // Appends paragraph to info panel
  });

  window.scrollTo({ top: 0, behavior: "smooth" }); // Scrolls smoothly to top
}

function renderCategories() { // Renders category filter pills in #category-nav
  const categories = ["All", ...new Set(posts.map((p) => p.category || "General"))]; // Unique categories starting with "All"
  if (!categories.includes(selectedCategory)) { // Resets category filter if no longer present
    selectedCategory = "All"; // Defaults to "All"
  }

  categoryNav.innerHTML = ""; // Clears category pills
  categories.forEach((cat) => { // Creates pill button for each category
    const btn = document.createElement("button"); // Button element
    btn.type = "button"; // Non-submit button
    btn.className = "cat-btn"; // Applies category pill styling
    btn.textContent = cat; // Sets category label
    const active = cat === selectedCategory; // Checks if active
    btn.classList.toggle("active", active); // Toggles .active class
    btn.setAttribute("aria-pressed", String(active)); // Sets aria-pressed state
    btn.addEventListener("click", () => { // Filters feed by clicked category
      selectedCategory = cat; // Updates active category
      renderCategories(); // Refreshes pill active state
      renderPostsGrid(); // Re-renders filtered post cards
    });
    categoryNav.appendChild(btn); // Adds pill button to nav
  });
}

function renderPostsGrid() { // Filters and renders post cards inside #posts-grid
  const term = searchInput.value.trim().toLowerCase(); // Lowercased search query
  clearSearchBtn.classList.toggle("hidden", !term); // Shows Clear button when search text is present

  const filtered = posts.filter((post) => { // Filters posts by category and search query
    const cat = post.category || "General"; // Fallback category
    const matchesCat = selectedCategory === "All" || cat === selectedCategory; // Category match check
    const bodyText = getPostParagraphs(post).join(" "); // Flattened body text for search
    const haystack = `${post.title || ""} ${post.summary || ""} ${bodyText} ${cat}`.toLowerCase(); // Searchable text
    const matchesSearch = !term || haystack.includes(term); // Search match check
    return matchesCat && matchesSearch; // Keeps post if both match
  });

  postsGrid.innerHTML = ""; // Clears existing cards

  if (filtered.length === 0) { // Shows empty message when no posts match
    const empty = document.createElement("div"); // Empty state container
    empty.className = "empty-state"; // Applies empty state card styling
    empty.textContent = "No blog posts match your current search or category filter."; // Empty state text
    postsGrid.appendChild(empty); // Appends empty state to grid
    return; // Exits early
  }

  filtered.forEach((post) => { // Renders a card for each matching post
    const card = document.createElement("article"); // Card container
    card.className = "post-card"; // Applies card styling
    card.addEventListener("click", () => openArticle(post)); // Opens article when card is clicked

    if (post.imageUrl && isSafeHttpUrl(post.imageUrl)) { // Renders cover thumbnail if valid URL exists
      const img = document.createElement("img"); // Thumbnail <img>
      img.className = "card-image"; // Applies card image styling
      img.src = post.imageUrl; // Sets thumbnail URL
      img.alt = post.title || "Post thumbnail"; // Sets alt text
      card.appendChild(img); // Adds thumbnail to top of card
    }

    const content = document.createElement("div"); // Card text wrapper
    content.className = "card-content"; // Applies card padding and flex layout

    const top = document.createElement("div"); // Top row inside card
    top.className = "card-top"; // Spaces category badge and read time

    const badge = document.createElement("span"); // Category badge
    badge.className = "badge"; // Applies badge styling
    badge.textContent = post.category || "General"; // Sets category text

    const readTime = document.createElement("span"); // Reading time label
    readTime.className = "read-time"; // Applies read-time styling
    readTime.textContent = `${getReadTimeMinutes(post)} min read`; // Sets estimated reading time

    top.append(badge, readTime); // Appends badge and read time

    const h2 = document.createElement("h2"); // Post title heading
    h2.textContent = post.title || "Untitled Post"; // Safely sets post title

    const excerpt = document.createElement("p"); // Excerpt paragraph
    excerpt.textContent = getPostExcerpt(post); // Safely sets post preview text

    const meta = document.createElement("div"); // Date row
    meta.className = "meta"; // Applies metadata styling
    meta.textContent = formatPostDate(post); // Sets formatted date

    content.append(top, h2, excerpt, meta); // Appends content blocks to card

    if (isAdminSignedIn) { // Adds Edit and Delete buttons when signed in as admin
      content.appendChild(buildAdminButtons(post)); // Appends admin action buttons
    }

    card.appendChild(content); // Appends content wrapper to card
    postsGrid.appendChild(card); // Appends card to grid
  });
}

async function loadPosts() { // Loads posts from Firestore ordered newest-first
  postsGrid.innerHTML = `<div class="empty-state">Loading posts...</div>`; // Shows loading state in grid
  try { // Queries Firestore `posts` collection
    const q = query(collection(db, "posts"), orderBy("createdAt", "desc")); // Newest posts first
    const snap = await getDocs(q); // Executes Firestore read
    posts = snap.docs.map((d) => ({ id: d.id, ...d.data() })); // Maps documents with their IDs
    syncLastViewedButton(); // Updates Last Viewed button visibility
    renderCategories(); // Renders category pills
    renderPostsGrid(); // Renders post cards
  } catch (err) { // Handles query error
    console.error("Error loading posts:", err); // Logs error to console
    postsGrid.innerHTML = `<div class="empty-state">Could not load posts. Please check your connection or Firestore rules.</div>`; // Displays error message
  }
}

if (readerEditImageUrl) { // Wires optional cover image URL input inside edit modal
  readerEditImageUrl.addEventListener("input", () => { // Updates preview as URL changes
    syncEditImagePreview(readerEditImageUrl.value); // Refreshes preview box
  });
}

if (readerClearImgBtn) { // Wires Remove Image button inside edit modal
  readerClearImgBtn.addEventListener("click", () => { // Clears image URL and hides preview
    if (readerEditImageUrl) readerEditImageUrl.value = ""; // Empties image URL input
    syncEditImagePreview(""); // Hides preview box
  });
}

if (readerEditContent) { // Wires live word counter to modal textarea
  readerEditContent.addEventListener("input", updateEditWordCount); // Updates word count on typing
}

if (readerEditForm) { // Wires edit modal form submission to Firestore updateDoc
  readerEditForm.addEventListener("submit", async (e) => { // Handles Save Changes submit
    e.preventDefault(); // Prevents default page reload
    if (!isAdminSignedIn) { // Ensures only authorized admin can update
      if (readerEditMsg) readerEditMsg.textContent = "Not authorized."; // Shows error message
      return; // Stops update
    }

    const id = readerEditId.value; // Target Firestore document ID
    const title = readerEditTitle.value.trim(); // Updated title
    const category = readerEditCategory.value.trim() || "General"; // Updated category
    const imageUrl = readerEditImageUrl ? readerEditImageUrl.value.trim() : ""; // Updated cover image URL
    const content = readerEditContent.value.trim(); // Updated multi-line body content

    if (!title || !content) { // Requires both title and content
      if (readerEditMsg) readerEditMsg.textContent = "Title and content cannot be empty."; // Shows validation error
      return; // Stops update
    }

    if (imageUrl && !isSafeHttpUrl(imageUrl)) { // Validates image URL when provided
      if (readerEditMsg) readerEditMsg.textContent = "Image URL must start with http:// or https:// (or leave blank)."; // Shows URL error
      return; // Stops update
    }

    readerSaveEditBtn.disabled = true; // Disables Save button while saving
    if (readerEditMsg) readerEditMsg.textContent = "Saving changes..."; // Shows saving status

    try { // Updates post fields in Firestore
      const updates = { // Fields to update on document
        title, // New title
        category, // New category
        content, // New multi-line body text
        updatedAt: serverTimestamp() // Server update timestamp
      };
      if (readerEditImageUrl) updates.imageUrl = imageUrl; // Includes imageUrl when field exists in modal

      await updateDoc(doc(db, "posts", id), updates); // Applies update to Firestore document
      closeEditModal(); // Closes edit modal
      await loadPosts(); // Reloads posts so feed reflects edits
      if (currentOpenPostId === id) { // Re-renders reader view if currently open
        const updated = posts.find((p) => p.id === id); // Finds updated post
        if (updated) openArticle(updated); // Refreshes open article
      }
    } catch (err) { // Handles update error
      console.error("Modal edit failed:", err); // Logs error
      if (readerEditMsg) readerEditMsg.textContent = `Save failed: ${err.code || err.message}`; // Shows error in modal
    } finally { // Always runs after try/catch
      readerSaveEditBtn.disabled = false; // Re-enables Save button
    }
  });
}

if (readerCloseEditBtn) readerCloseEditBtn.addEventListener("click", closeEditModal); // Closes modal via Close button
if (readerCancelEditBtn) readerCancelEditBtn.addEventListener("click", closeEditModal); // Closes modal via Cancel button
if (readerEditDialog) { // Closes modal when clicking outside dialog box on backdrop
  readerEditDialog.addEventListener("click", (e) => { // Backdrop click handler
    if (e.target === readerEditDialog) closeEditModal(); // Closes when clicking backdrop directly
  });
}

onAuthStateChanged(auth, (user) => { // Updates admin state when sign-in status changes
  isAdminSignedIn = Boolean(user && user.uid === ADMIN_UID); // True only for ADMIN_UID
  renderPostsGrid(); // Updates card buttons
  if (currentOpenPostId) { // Refreshes open article admin controls if viewing a post
    const currentPost = posts.find((p) => p.id === currentOpenPostId); // Finds open post
    if (currentPost) openArticle(currentPost); // Re-renders reader view
  }
});

homeBtn.addEventListener("click", showFeedView); // Home button switches to feed view
brandLink.addEventListener("click", (e) => { // Brand link switches to feed without anchor reload
  e.preventDefault(); // Prevents "#" jump
  showFeedView(); // Shows feed
});

lastViewedBtn.addEventListener("click", () => { // Opens last viewed post when clicked
  const savedId = localStorage.getItem(LAST_VIEWED_KEY); // Reads saved post ID
  const target = posts.find((p) => p.id === savedId); // Finds matching post
  if (target) openArticle(target); // Opens article in reader
});

backBtn.addEventListener("click", showFeedView); // Reader Back button returns to feed
closeInfoBtn.addEventListener("click", showFeedView); // Info panel Back button returns to feed

searchInput.addEventListener("input", renderPostsGrid); // Filters feed as user types in search input
clearSearchBtn.addEventListener("click", () => { // Clears search box and re-renders feed
  searchInput.value = ""; // Clears search input
  renderPostsGrid(); // Updates feed
  searchInput.focus(); // Returns focus to search input
});

footerPageButtons.forEach((btn) => { // Wires footer buttons to open info pages
  btn.addEventListener("click", () => openInfoPage(btn.dataset.page)); // Opens matching info page
});

loadPosts(); // Loads blog posts immediately on startup
// ... all your functions and modal/form listeners above ...

onAuthStateChanged(auth, (user) => { // Toggles admin Edit/Delete buttons without redirecting to admin.html
  isAdminSignedIn = Boolean(user && user.uid === ADMIN_UID); // True only when signed in as ADMIN_UID
  renderPostsGrid(); // Refreshes cards to show or hide Edit/Delete buttons
  if (currentOpenPostId) { // Updates Edit/Delete buttons in open article if one is currently open
    const currentPost = posts.find((p) => p.id === currentOpenPostId); // Finds open post
    if (currentPost) openArticle(currentPost); // Re-renders reader view
  }
});

homeBtn.addEventListener("click", showFeedView); // Returns to main post feed
brandLink.addEventListener("click", (e) => { // Returns to feed when brand text is clicked
  e.preventDefault(); // Prevents default "#" anchor jump
  showFeedView(); // Shows feed
});

lastViewedBtn.addEventListener("click", () => { // Opens last read post
  const savedId = localStorage.getItem(LAST_VIEWED_KEY); // Reads saved post ID
  const target = posts.find((p) => p.id === savedId); // Finds matching post
  if (target) openArticle(target); // Opens article
});

backBtn.addEventListener("click", showFeedView); // Returns from reader to feed
closeInfoBtn.addEventListener("click", showFeedView); // Returns from info panel to feed

searchInput.addEventListener("input", renderPostsGrid); // Filters feed as user types
clearSearchBtn.addEventListener("click", () => { // Clears search input and resets feed
  searchInput.value = ""; // Clears search box
  renderPostsGrid(); // Re-renders feed
  searchInput.focus(); // Keeps focus in search box
});

footerPageButtons.forEach((btn) => { // Opens info pages from footer buttons
  btn.addEventListener("click", () => openInfoPage(btn.dataset.page)); // Shows matching info page
});

loadPosts(); // Loads blog posts from Firestore on page load
