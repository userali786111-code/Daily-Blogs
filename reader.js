import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";
import {
  collection,
  getDocs,
  doc,
  updateDoc,
  deleteDoc,
  query,
  orderBy,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";
import { auth, db, ADMIN_UID } from "./firebase-config.js";

// Header & navigation
const themeButtons = document.querySelectorAll(".theme-btn");
const brandLink = document.getElementById("brand-link");
const homeBtn = document.getElementById("home-btn");
const lastViewedBtn = document.getElementById("last-viewed-btn");
const categoryNav = document.getElementById("category-nav");

// Feed & search
const heroSection = document.getElementById("hero-section");
const searchInput = document.getElementById("search-input");
const clearSearchBtn = document.getElementById("clear-search-btn");
const postsGrid = document.getElementById("posts-grid");

// Reader view
const articleReader = document.getElementById("article-reader");
const backBtn = document.getElementById("back-btn");
const readerCategory = document.getElementById("reader-category");
const readerTitle = document.getElementById("reader-title");
const readerMeta = document.getElementById("reader-meta");
const readerAdminActions = document.getElementById("reader-admin-actions");
const readerImage = document.getElementById("reader-image");
const readerBody = document.getElementById("reader-body");

// Info pages
const infoPanel = document.getElementById("info-panel");
const closeInfoBtn = document.getElementById("close-info-btn");
const infoTitle = document.getElementById("info-title");
const infoContent = document.getElementById("info-content");
const footerPageButtons = document.querySelectorAll(".footer-link-btn[data-page]");

// Edit modal
const readerEditDialog = document.getElementById("reader-edit-dialog");
const readerEditForm = document.getElementById("reader-edit-form");
const readerEditId = document.getElementById("reader-edit-id");
const readerEditTitle = document.getElementById("reader-edit-title");
const readerEditCategory = document.getElementById("reader-edit-category");
const readerEditImageUrl = document.getElementById("reader-edit-image-url");
const readerEditPreviewWrap = document.getElementById("reader-edit-preview-wrap");
const readerEditPreviewImg = document.getElementById("reader-edit-preview-img");
const readerClearImgBtn = document.getElementById("reader-clear-img-btn");
const readerEditContent = document.getElementById("reader-edit-content");
const readerEditWordCount = document.getElementById("reader-edit-word-count");
const readerSaveEditBtn = document.getElementById("reader-save-edit-btn");
const readerCloseEditBtn = document.getElementById("reader-close-edit-btn");
const readerCancelEditBtn = document.getElementById("reader-cancel-edit-btn");
const readerEditMsg = document.getElementById("reader-edit-msg");

const LAST_VIEWED_KEY = "blogs129-last-viewed-id";
const EXPECTED_ADMIN_UID = String(ADMIN_UID || "").trim();

let posts = [];
let selectedCategory = "All";
let currentOpenPostId = null;
let isAdminSignedIn = false;
let hasOpenedDeepLink = false;

const INFO_PAGES = {
  about: {
    title: "About Daily Blog",
    paragraphs: [
      "Daily Blog shares practical guides, updates, and written notes in a clean, distraction-free reading layout.",
      "Switch between Light, Dark, and warm Reader mode anytime from the top bar."
    ]
  },
  contact: {
    title: "Contact",
    paragraphs: [
      "Have feedback, corrections, or topic ideas? Reach out through our admin studio or site contact channels."
    ]
  },
  privacy: {
    title: "Privacy Policy",
    paragraphs: [
      "We store UI preferences such as your chosen display theme and last viewed article ID locally in your browser.",
      "Public blog posts are read from Cloud Firestore without requiring visitor sign-in."
    ]
  },
  terms: {
    title: "Terms of Service",
    paragraphs: [
      "Articles and guides are provided for informational purposes. Please do not copy or republish full posts without permission."
    ]
  },
  disclaimer: {
    title: "Disclaimer",
    paragraphs: [
      "Content published on this site reflects the author's notes and research at the time of writing and may be updated without notice."
    ]
  }
};

function applyTheme(theme) {
  const valid = ["light", "dark", "reader"].includes(theme) ? theme : "light";
  document.body.setAttribute("data-theme", valid);
  localStorage.setItem("blog-theme", valid);
  themeButtons.forEach((btn) => {
    const active = btn.dataset.theme === valid;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-pressed", String(active));
  });
}

themeButtons.forEach((btn) => {
  btn.addEventListener("click", () => applyTheme(btn.dataset.theme));
});
applyTheme(localStorage.getItem("blog-theme") || "light");

function isSafeHttpUrl(url = "") {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function isPublicPost(post) {
  const status = post.status || "published";
  return status === "published" && post.deleted !== true;
}

function getPostParagraphs(post) {
  if (Array.isArray(post.paragraphs) && post.paragraphs.length > 0) {
    return post.paragraphs;
  }
  return String(post.content || "")
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}

function getReadTimeMinutes(post) {
  const words = getPostParagraphs(post).join(" ").trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200));
}

function getTimestampMs(post) {
  const ts = post.createdAt;
  if (!ts) return 0;
  if (typeof ts.toMillis === "function") return ts.toMillis();
  if (typeof ts.toDate === "function") return ts.toDate().getTime();
  if (typeof ts.seconds === "number") return ts.seconds * 1000;
  return 0;
}

function formatPostDate(post) {
  const ms = getTimestampMs(post);
  if (ms > 0) {
    return new Date(ms).toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric"
    });
  }
  return post.date || "Recent";
}

function getPostExcerpt(post, maxLen = 150) {
  if (post.summary) return post.summary;
  const text = getPostParagraphs(post).join(" ");
  return text.length > maxLen ? `${text.slice(0, maxLen).trim()}...` : text;
}

function updateEditWordCount() {
  if (!readerEditContent || !readerEditWordCount) return;
  const text = readerEditContent.value.trim();
  const words = text ? text.split(/\s+/).length : 0;
  const mins = Math.max(1, Math.ceil(words / 200));
  readerEditWordCount.textContent = `${words} ${words === 1 ? "word" : "words"} · ${mins} min read`;
}

function syncEditImagePreview(url) {
  if (!readerEditPreviewWrap || !readerEditPreviewImg) return;
  const cleanUrl = String(url || "").trim();
  if (!cleanUrl || !isSafeHttpUrl(cleanUrl)) {
    readerEditPreviewImg.src = "";
    readerEditPreviewWrap.classList.add("hidden");
    return;
  }
  readerEditPreviewImg.src = cleanUrl;
  readerEditPreviewWrap.classList.remove("hidden");
}

function closeEditModal() {
  if (!readerEditDialog) return;
  if (readerEditMsg) readerEditMsg.textContent = "";
  if (readerEditPreviewImg) readerEditPreviewImg.src = "";
  readerEditDialog.close();
}

function openEditModal(post) {
  if (!isAdminSignedIn) return;
  if (!readerEditDialog || typeof readerEditDialog.showModal !== "function") {
    window.alert("Edit modal is not available on this page.");
    return;
  }

  readerEditId.value = post.id;
  readerEditTitle.value = post.title || "";
  readerEditCategory.value = post.category || "General";
  if (readerEditImageUrl) readerEditImageUrl.value = post.imageUrl || "";
  readerEditContent.value = getPostParagraphs(post).join("\n\n");
  if (readerEditMsg) readerEditMsg.textContent = "";
  syncEditImagePreview(post.imageUrl || "");
  updateEditWordCount();
  readerEditDialog.showModal();
}

function showFeedView() {
  currentOpenPostId = null;
  heroSection.classList.remove("hidden");
  postsGrid.classList.remove("hidden");
  articleReader.classList.add("hidden");
  infoPanel.classList.add("hidden");
  readerImage.src = "";
  readerImage.classList.add("hidden");
  homeBtn.classList.add("active");
}

function syncLastViewedButton() {
  const savedId = localStorage.getItem(LAST_VIEWED_KEY);
  const exists = savedId && posts.some((p) => p.id === savedId);
  lastViewedBtn.classList.toggle("hidden", !exists);
}

async function deletePostFromBlog(post) {
  if (!isAdminSignedIn) return;
  const confirmed = window.confirm(`Move "${post.title || "Untitled"}" to Trash or delete permanently?\nClick OK to delete permanently.`);
  if (!confirmed) return;

  try {
    await deleteDoc(doc(db, "posts", post.id));
    if (localStorage.getItem(LAST_VIEWED_KEY) === post.id) {
      localStorage.removeItem(LAST_VIEWED_KEY);
    }
    await loadPosts();
    if (currentOpenPostId === post.id) {
      showFeedView();
    }
  } catch (err) {
    console.error("Delete failed:", err);
    window.alert(`Delete failed: ${err.code || err.message}`);
  }
}

function buildAdminButtons(post) {
  const wrap = document.createElement("div");
  wrap.className = "actions";
  wrap.style.marginTop = "8px";

  const editBtn = document.createElement("button");
  editBtn.type = "button";
  editBtn.className = "nav-btn";
  editBtn.textContent = "Edit";
  editBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    openEditModal(post);
  });

  const delBtn = document.createElement("button");
  delBtn.type = "button";
  delBtn.className = "clear-search-btn danger";
  delBtn.textContent = "Delete";
  delBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    deletePostFromBlog(post);
  });

  wrap.append(editBtn, delBtn);
  return wrap;
}

function openArticle(post) {
  currentOpenPostId = post.id;
  localStorage.setItem(LAST_VIEWED_KEY, post.id);
  syncLastViewedButton();

  heroSection.classList.add("hidden");
  postsGrid.classList.add("hidden");
  infoPanel.classList.add("hidden");
  articleReader.classList.remove("hidden");
  homeBtn.classList.remove("active");

  readerCategory.textContent = post.category || "General";
  readerTitle.textContent = post.title || "Untitled Post";
  readerMeta.textContent = `${formatPostDate(post)} · ${getReadTimeMinutes(post)} min read`;

  if (post.imageUrl && isSafeHttpUrl(post.imageUrl)) {
    readerImage.src = post.imageUrl;
    readerImage.alt = post.title || "Article cover image";
    readerImage.classList.remove("hidden");
  } else {
    readerImage.src = "";
    readerImage.classList.add("hidden");
  }

  readerBody.innerHTML = "";
  getPostParagraphs(post).forEach((para) => {
    const p = document.createElement("p");
    p.textContent = para;
    readerBody.appendChild(p);
  });

  readerAdminActions.innerHTML = "";
  if (isAdminSignedIn) {
    readerAdminActions.classList.remove("hidden");
    readerAdminActions.appendChild(buildAdminButtons(post));
  } else {
    readerAdminActions.classList.add("hidden");
  }

  window.scrollTo({ top: 0, behavior: "smooth" });
}

function openInfoPage(pageKey) {
  const page = INFO_PAGES[pageKey];
  if (!page) return;

  currentOpenPostId = null;
  heroSection.classList.add("hidden");
  postsGrid.classList.add("hidden");
  articleReader.classList.add("hidden");
  infoPanel.classList.remove("hidden");
  homeBtn.classList.remove("active");

  infoTitle.textContent = page.title;
  infoContent.innerHTML = "";
  page.paragraphs.forEach((text) => {
    const p = document.createElement("p");
    p.textContent = text;
    infoContent.appendChild(p);
  });

  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderCategories() {
  const categories = ["All", ...new Set(posts.map((p) => p.category || "General"))];
  if (!categories.includes(selectedCategory)) {
    selectedCategory = "All";
  }

  categoryNav.innerHTML = "";
  categories.forEach((cat) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "cat-btn";
    btn.textContent = cat;
    const active = cat === selectedCategory;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-pressed", String(active));
    btn.addEventListener("click", () => {
      selectedCategory = cat;
      renderCategories();
      renderPostsGrid();
    });
    categoryNav.appendChild(btn);
  });
}

function renderPostsGrid() {
  const term = searchInput.value.trim().toLowerCase();
  clearSearchBtn.classList.toggle("hidden", !term);

  const filtered = posts.filter((post) => {
    const cat = post.category || "General";
    const matchesCat = selectedCategory === "All" || cat === selectedCategory;
    const bodyText = getPostParagraphs(post).join(" ");
    const haystack = `${post.title || ""} ${post.summary || ""} ${bodyText} ${cat}`.toLowerCase();
    const matchesSearch = !term || haystack.includes(term);
    return matchesCat && matchesSearch;
  });

  postsGrid.innerHTML = "";

  if (filtered.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = "No blog posts match your current search or category filter.";
    postsGrid.appendChild(empty);
    return;
  }

  filtered.forEach((post) => {
    const card = document.createElement("article");
    card.className = "post-card";
    card.addEventListener("click", () => openArticle(post));

    if (post.imageUrl && isSafeHttpUrl(post.imageUrl)) {
      const img = document.createElement("img");
      img.className = "card-image";
      img.src = post.imageUrl;
      img.alt = post.title || "Post thumbnail";
      card.appendChild(img);
    }

    const content = document.createElement("div");
    content.className = "card-content";

    const top = document.createElement("div");
    top.className = "card-top";

    const badge = document.createElement("span");
    badge.className = "badge";
    badge.textContent = post.category || "General";

    const readTime = document.createElement("span");
    readTime.className = "read-time";
    readTime.textContent = `${getReadTimeMinutes(post)} min read`;

    top.append(badge, readTime);

    const h2 = document.createElement("h2");
    h2.textContent = post.title || "Untitled Post";

    const excerpt = document.createElement("p");
    excerpt.textContent = getPostExcerpt(post);

    const meta = document.createElement("div");
    meta.className = "meta";
    meta.textContent = formatPostDate(post);

    content.append(top, h2, excerpt, meta);

    if (isAdminSignedIn) {
      content.appendChild(buildAdminButtons(post));
    }

    card.appendChild(content);
    postsGrid.appendChild(card);
  });
}

async function loadPosts() {
  postsGrid.innerHTML = `<div class="empty-state">Loading posts...</div>`;
  try {
    let snap;
    try {
      const q = query(collection(db, "posts"), orderBy("createdAt", "desc"));
      snap = await getDocs(q);
    } catch {
      snap = await getDocs(collection(db, "posts"));
    }

    posts = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter(isPublicPost)
      .sort((a, b) => getTimestampMs(b) - getTimestampMs(a));

    syncLastViewedButton();
    renderCategories();
    renderPostsGrid();

    if (!hasOpenedDeepLink) {
      hasOpenedDeepLink = true;
      const requestedId = new URLSearchParams(window.location.search).get("post");
      if (requestedId) {
        const deepPost = posts.find((p) => p.id === requestedId);
        if (deepPost) openArticle(deepPost);
      }
    }
  } catch (err) {
    console.error("Error loading posts:", err);
    postsGrid.innerHTML = `<div class="empty-state">Could not load posts. Please check your connection or Firestore rules.</div>`;
  }
}

if (readerEditImageUrl) {
  readerEditImageUrl.addEventListener("input", () => syncEditImagePreview(readerEditImageUrl.value));
}

if (readerClearImgBtn) {
  readerClearImgBtn.addEventListener("click", () => {
    if (readerEditImageUrl) readerEditImageUrl.value = "";
    syncEditImagePreview("");
  });
}

if (readerEditContent) {
  readerEditContent.addEventListener("input", updateEditWordCount);
}

if (readerEditForm) {
  readerEditForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!isAdminSignedIn) {
      if (readerEditMsg) readerEditMsg.textContent = "Not authorized.";
      return;
    }

    const id = readerEditId.value;
    const title = readerEditTitle.value.trim();
    const category = readerEditCategory.value.trim() || "General";
    const imageUrl = readerEditImageUrl ? readerEditImageUrl.value.trim() : "";
    const content = readerEditContent.value.trim();

    if (!title || !content) {
      if (readerEditMsg) readerEditMsg.textContent = "Title and content cannot be empty.";
      return;
    }

    if (imageUrl && !isSafeHttpUrl(imageUrl)) {
      if (readerEditMsg) readerEditMsg.textContent = "Image URL must start with http:// or https:// (or leave blank).";
      return;
    }

    readerSaveEditBtn.disabled = true;
    if (readerEditMsg) readerEditMsg.textContent = "Saving changes...";

    try {
      const updates = {
        title,
        category,
        content,
        updatedAt: serverTimestamp()
      };
      if (readerEditImageUrl) updates.imageUrl = imageUrl;

      await updateDoc(doc(db, "posts", id), updates);
      closeEditModal();
      await loadPosts();
      if (currentOpenPostId === id) {
        const updated = posts.find((p) => p.id === id);
        if (updated) openArticle(updated);
      }
    } catch (err) {
      console.error("Modal edit failed:", err);
      if (readerEditMsg) readerEditMsg.textContent = `Save failed: ${err.code || err.message}`;
    } finally {
      readerSaveEditBtn.disabled = false;
    }
  });
}

if (readerCloseEditBtn) readerCloseEditBtn.addEventListener("click", closeEditModal);
if (readerCancelEditBtn) readerCancelEditBtn.addEventListener("click", closeEditModal);
if (readerEditDialog) {
  readerEditDialog.addEventListener("click", (e) => {
    if (e.target === readerEditDialog) closeEditModal();
  });
}

onAuthStateChanged(auth, (user) => {
  isAdminSignedIn = Boolean(user && (!EXPECTED_ADMIN_UID || user.uid === EXPECTED_ADMIN_UID));
  renderPostsGrid();
  if (currentOpenPostId) {
    const currentPost = posts.find((p) => p.id === currentOpenPostId);
    if (currentPost) openArticle(currentPost);
  }
});

homeBtn.addEventListener("click", showFeedView);
brandLink.addEventListener("click", (e) => {
  e.preventDefault();
  showFeedView();
});

lastViewedBtn.addEventListener("click", () => {
  const savedId = localStorage.getItem(LAST_VIEWED_KEY);
  const target = posts.find((p) => p.id === savedId);
  if (target) openArticle(target);
});

backBtn.addEventListener("click", showFeedView);
closeInfoBtn.addEventListener("click", showFeedView);

searchInput.addEventListener("input", renderPostsGrid);
clearSearchBtn.addEventListener("click", () => {
  searchInput.value = "";
  renderPostsGrid();
  searchInput.focus();
});

footerPageButtons.forEach((btn) => {
  btn.addEventListener("click", () => openInfoPage(btn.dataset.page));
});

loadPosts();
