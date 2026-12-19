import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";
import {
  collection,
  getDocs,
  addDoc,
  doc,
  updateDoc,
  deleteDoc,
  query,
  orderBy,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";
import { auth, db, ADMIN_UID } from "./firebase-config.js";

const EXPECTED_ADMIN_UID = String(ADMIN_UID || "").trim();

const themeButtons = document.querySelectorAll(".theme-btn");

const loginSection = document.getElementById("login-section");
const adminShell = document.getElementById("admin-shell");
const adminHorizWrap = document.getElementById("admin-horiz-wrap");
const adminHorizNav = document.getElementById("admin-horiz-nav");
const sidebarToggleBtn = document.getElementById("sidebar-toggle-btn");
const adminLoginForm = document.getElementById("admin-login-form");
const adminEmail = document.getElementById("admin-email");
const adminPassword = document.getElementById("admin-password");
const adminLoginBtn = document.getElementById("admin-login-btn");
const adminLoginMsg = document.getElementById("admin-login-msg");
const adminLogoutBtn = document.getElementById("admin-logout-btn");
const adminUserLabel = document.getElementById("admin-user-label");
const sidebarRefreshBtn = document.getElementById("sidebar-refresh-btn");
const horizLinks = document.querySelectorAll(".horiz-link[data-view]");
const jumpViewButtons = document.querySelectorAll("[data-jump-view]");
const adminViews = document.querySelectorAll(".admin-view");

const homePreviewFrame = document.getElementById("home-preview-frame");
const previewFrameShell = document.getElementById("preview-frame-shell");
const reloadPreviewBtn = document.getElementById("reload-preview-btn");
const previewSizeButtons = document.querySelectorAll(".preview-size-btn");

const statPublished = document.getElementById("stat-published");
const statDrafts = document.getElementById("stat-drafts");
const statTrash = document.getElementById("stat-trash");
const statCategories = document.getElementById("stat-categories");
const statWords = document.getElementById("stat-words");
const categorySuggestions = document.getElementById("category-suggestions");
const dashboardRecentList = document.getElementById("dashboard-recent-list");

const createPostForm = document.getElementById("create-post-form");
const createTitle = document.getElementById("create-title");
const createCategory = document.getElementById("create-category");
const createSummary = document.getElementById("create-summary");
const createStatus = document.getElementById("create-status");
const createImageUrl = document.getElementById("create-image-url");
const createPreviewWrap = document.getElementById("create-preview-wrap");
const createPreviewImg = document.getElementById("create-preview-img");
const createClearImgBtn = document.getElementById("create-clear-img-btn");
const createContent = document.getElementById("create-content");
const createWordCount = document.getElementById("create-word-count");
const createSubmitBtn = document.getElementById("create-submit-btn");
const createResetBtn = document.getElementById("create-reset-btn");
const createMsg = document.getElementById("create-msg");

const adminSearchInput = document.getElementById("admin-search-input");
const adminCategoryFilter = document.getElementById("admin-category-filter");
const adminPostsList = document.getElementById("admin-posts-list");
const adminDraftsList = document.getElementById("admin-drafts-list");
const adminTrashList = document.getElementById("admin-trash-list");
const emptyTrashBtn = document.getElementById("empty-trash-btn");
const adminCategoriesList = document.getElementById("admin-categories-list");
const adminMediaGrid = document.getElementById("admin-media-grid");

const exportJsonBtn = document.getElementById("export-json-btn");
const copyBlogUrlBtn = document.getElementById("copy-blog-url-btn");
const settingsMsg = document.getElementById("settings-msg");
const adminToast = document.getElementById("admin-toast");

const readerEditDialog = document.getElementById("reader-edit-dialog");
const readerEditForm = document.getElementById("reader-edit-form");
const readerEditId = document.getElementById("reader-edit-id");
const readerEditTitle = document.getElementById("reader-edit-title");
const readerEditCategory = document.getElementById("reader-edit-category");
const readerEditSummary = document.getElementById("reader-edit-summary");
const readerEditStatus = document.getElementById("reader-edit-status");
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

const reshareDialog = document.getElementById("reshare-dialog");
const reshareCloseBtn = document.getElementById("reshare-close-btn");
const resharePostTitle = document.getElementById("reshare-post-title");
const reshareUrlInput = document.getElementById("reshare-url-input");
const reshareCopyBtn = document.getElementById("reshare-copy-btn");
const reshareWhatsapp = document.getElementById("reshare-whatsapp");
const reshareX = document.getElementById("reshare-x");
const reshareFacebook = document.getElementById("reshare-facebook");
const reshareBumpBtn = document.getElementById("reshare-bump-btn");
const reshareMsg = document.getElementById("reshare-msg");

let posts = [];
let isAdminSignedIn = false;
let manualSignInInProgress = false;
let activeResharePost = null;
let toastTimer = null;

function showToast(text) {
  if (!adminToast) return;
  adminToast.textContent = text;
  adminToast.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => adminToast.classList.add("hidden"), 2600);
}

function syncPreviewTheme(theme) {
  try {
    homePreviewFrame?.contentDocument?.body?.setAttribute("data-theme", theme);
  } catch {
    // Ignore cross-origin or pre-load errors
  }
}

function refreshHomePreview() {
  if (!homePreviewFrame) return;
  const url = new URL("./index.html", window.location.href);
  url.searchParams.set("preview", String(Date.now()));
  homePreviewFrame.src = url.toString();
}

function applyTheme(theme) {
  const valid = ["light", "dark", "reader"].includes(theme) ? theme : "light";
  document.body.setAttribute("data-theme", valid);
  localStorage.setItem("blog-theme", valid);
  themeButtons.forEach((btn) => {
    const active = btn.dataset.theme === valid;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-pressed", String(active));
  });
  syncPreviewTheme(valid);
}

themeButtons.forEach((btn) => btn.addEventListener("click", () => applyTheme(btn.dataset.theme)));
applyTheme(localStorage.getItem("blog-theme") || "light");

function switchView(viewName) {
  adminViews.forEach((view) => view.classList.toggle("hidden", view.id !== `view-${viewName}`));
  horizLinks.forEach((btn) => btn.classList.toggle("active", btn.dataset.view === viewName));
  adminHorizNav?.classList.remove("open");
  sidebarToggleBtn?.setAttribute("aria-expanded", "false");
  if (viewName === "home-preview") {
    refreshHomePreview();
  }
}

horizLinks.forEach((btn) => btn.addEventListener("click", () => switchView(btn.dataset.view)));
jumpViewButtons.forEach((btn) => btn.addEventListener("click", () => switchView(btn.dataset.jumpView)));

sidebarToggleBtn?.addEventListener("click", () => {
  const isOpen = adminHorizNav?.classList.toggle("open");
  sidebarToggleBtn.setAttribute("aria-expanded", String(Boolean(isOpen)));
});

previewSizeButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    const mode = btn.dataset.previewWidth;
    previewFrameShell?.classList.toggle("mobile", mode === "mobile");
    previewSizeButtons.forEach((b) => b.classList.toggle("active", b === btn));
  });
});

reloadPreviewBtn?.addEventListener("click", refreshHomePreview);

function isSafeHttpUrl(url = "") {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function isAuthorizedAdmin(user) {
  if (!user) return false;
  return EXPECTED_ADMIN_UID ? user.uid === EXPECTED_ADMIN_UID : true;
}

function getPostStatus(post) {
  if (post.status === "trash" || post.deleted === true) return "trash";
  if (post.status === "draft") return "draft";
  return "published";
}

function getTimestampMs(post) {
  const ts = post.createdAt;
  if (!ts) return 0;
  if (typeof ts.toMillis === "function") return ts.toMillis();
  if (typeof ts.toDate === "function") return ts.toDate().getTime();
  if (typeof ts.seconds === "number") return ts.seconds * 1000;
  return 0;
}

function getPostParagraphs(post) {
  if (Array.isArray(post.paragraphs) && post.paragraphs.length > 0) return post.paragraphs;
  return String(post.content || "")
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}

function countWords(text) {
  const trimmed = String(text || "").trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

function updateWordReadout(textareaEl, labelEl) {
  const words = countWords(textareaEl.value);
  const mins = Math.max(1, Math.ceil(words / 200));
  labelEl.textContent = `${words} ${words === 1 ? "word" : "words"} · ${mins} min read`;
}

function syncImagePreview(url, wrapEl, imgEl) {
  const cleanUrl = String(url || "").trim();
  if (!cleanUrl || !isSafeHttpUrl(cleanUrl)) {
    imgEl.src = "";
    wrapEl.classList.add("hidden");
    return;
  }
  imgEl.src = cleanUrl;
  wrapEl.classList.remove("hidden");
}

function getPublicPostUrl(post) {
  const base = new URL("./index.html", window.location.href).href;
  return `${base}?post=${encodeURIComponent(post.id)}`;
}

function showLoggedOutView() {
  isAdminSignedIn = false;
  loginSection?.classList.remove("hidden");
  adminShell?.classList.add("hidden");
  adminHorizWrap?.classList.add("hidden");
  adminLogoutBtn?.classList.add("hidden");
  posts = [];
}

function showLoggedInView(user) {
  isAdminSignedIn = true;
  loginSection?.classList.add("hidden");
  adminShell?.classList.remove("hidden");
  adminHorizWrap?.classList.remove("hidden");
  adminLogoutBtn?.classList.remove("hidden");
  if (adminUserLabel) adminUserLabel.textContent = user.email || user.uid;
  if (adminLoginMsg) adminLoginMsg.textContent = "";
}

function openEditModal(post) {
  if (!isAdminSignedIn) return;
  readerEditId.value = post.id;
  readerEditTitle.value = post.title || "";
  readerEditCategory.value = post.category || "General";
  readerEditSummary.value = post.summary || "";
  readerEditStatus.value = getPostStatus(post) === "draft" ? "draft" : "published";
  readerEditImageUrl.value = post.imageUrl || "";
  readerEditContent.value = getPostParagraphs(post).join("\n\n");
  readerEditMsg.textContent = "";
  syncImagePreview(post.imageUrl || "", readerEditPreviewWrap, readerEditPreviewImg);
  updateWordReadout(readerEditContent, readerEditWordCount);
  readerEditDialog.showModal();
}

function closeEditModal() {
  readerEditMsg.textContent = "";
  readerEditPreviewImg.src = "";
  readerEditDialog.close();
}

function openReshareModal(post) {
  if (!isAdminSignedIn) return;
  activeResharePost = post;
  const shareUrl = getPublicPostUrl(post);
  const shareText = `${post.title || "Check out this post"} — ${shareUrl}`;

  resharePostTitle.textContent = post.title || "Untitled Post";
  reshareUrlInput.value = shareUrl;
  reshareWhatsapp.href = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
  reshareX.href = `https://twitter.com/intent/tweet?text=${encodeURIComponent(post.title || "")}&url=${encodeURIComponent(shareUrl)}`;
  reshareFacebook.href = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`;
  reshareMsg.textContent = "";
  reshareDialog.showModal();
}

async function copyText(text, successMsg = "Copied to clipboard.") {
  try {
    await navigator.clipboard.writeText(text);
    showToast(successMsg);
  } catch {
    showToast("Copy failed—select and copy manually.");
  }
}

async function updatePostStatus(post, newStatus) {
  try {
    await updateDoc(doc(db, "posts", post.id), {
      status: newStatus,
      deleted: newStatus === "trash",
      updatedAt: serverTimestamp()
    });
    showToast(`Post moved to ${newStatus}.`);
    await loadPosts();
    refreshHomePreview();
  } catch (err) {
    console.error("Status update failed:", err);
    showToast(`Error: ${err.code || err.message}`);
  }
}

async function duplicatePost(post) {
  try {
    await addDoc(collection(db, "posts"), {
      title: `${post.title || "Untitled"} (Copy)`,
      category: post.category || "General",
      summary: post.summary || "",
      imageUrl: post.imageUrl || "",
      content: getPostParagraphs(post).join("\n\n"),
      status: "draft",
      deleted: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    showToast("Duplicated as a new draft.");
    await loadPosts();
  } catch (err) {
    console.error("Duplicate failed:", err);
    showToast(`Error: ${err.code || err.message}`);
  }
}

async function permanentDeletePost(post) {
  if (!window.confirm(`Permanently delete "${post.title || "Untitled"}"? This cannot be undone.`)) return;
  try {
    await deleteDoc(doc(db, "posts", post.id));
    showToast("Post permanently deleted.");
    await loadPosts();
    refreshHomePreview();
  } catch (err) {
    console.error("Delete failed:", err);
    showToast(`Error: ${err.code || err.message}`);
  }
}

function buildPostRow(post, mode) {
  const row = document.createElement("div");
  row.className = "admin-post-row";

  const meta = document.createElement("div");
  meta.className = "admin-post-meta";

  const top = document.createElement("div");
  top.className = "card-top";
  const badge = document.createElement("span");
  badge.className = "badge";
  badge.textContent = post.category || "General";

  const words = countWords(getPostParagraphs(post).join(" "));
  const readTime = document.createElement("span");
  readTime.className = "read-time";
  readTime.textContent = `${words} words · ${Math.max(1, Math.ceil(words / 200))} min read`;
  top.append(badge, readTime);

  const title = document.createElement("div");
  title.className = "admin-post-title";
  title.textContent = post.title || "Untitled Post";

  meta.append(top, title);

  const actions = document.createElement("div");
  actions.className = "actions";

  if (mode === "trash") {
    const restoreBtn = document.createElement("button");
    restoreBtn.type = "button";
    restoreBtn.className = "nav-btn";
    restoreBtn.textContent = "Restore";
    restoreBtn.addEventListener("click", () => updatePostStatus(post, "draft"));

    const permDelBtn = document.createElement("button");
    permDelBtn.type = "button";
    permDelBtn.className = "clear-search-btn danger";
    permDelBtn.textContent = "Delete Forever";
    permDelBtn.addEventListener("click", () => permanentDeletePost(post));

    actions.append(restoreBtn, permDelBtn);
  } else {
    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "nav-btn";
    editBtn.textContent = "Edit";
    editBtn.addEventListener("click", () => openEditModal(post));

    const reshareBtn = document.createElement("button");
    reshareBtn.type = "button";
    reshareBtn.className = "nav-btn";
    reshareBtn.textContent = "Reshare";
    reshareBtn.addEventListener("click", () => openReshareModal(post));

    const dupBtn = document.createElement("button");
    dupBtn.type = "button";
    dupBtn.className = "nav-btn";
    dupBtn.textContent = "Duplicate";
    dupBtn.addEventListener("click", () => duplicatePost(post));

    const toggleBtn = document.createElement("button");
    toggleBtn.type = "button";
    toggleBtn.className = "nav-btn";
    toggleBtn.textContent = mode === "draft" ? "Publish" : "To Draft";
    toggleBtn.addEventListener("click", () => updatePostStatus(post, mode === "draft" ? "published" : "draft"));

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "clear-search-btn danger";
    delBtn.textContent = "Trash";
    delBtn.addEventListener("click", () => updatePostStatus(post, "trash"));

    actions.append(editBtn, reshareBtn, dupBtn, toggleBtn, delBtn);
  }

  row.append(meta, actions);
  return row;
}

function renderAllViews() {
  const published = posts.filter((p) => getPostStatus(p) === "published");
  const drafts = posts.filter((p) => getPostStatus(p) === "draft");
  const trash = posts.filter((p) => getPostStatus(p) === "trash");
  const activePosts = posts.filter((p) => getPostStatus(p) !== "trash");
  const categories = [...new Set(activePosts.map((p) => (p.category || "General").trim()))].sort();
  const totalWords = activePosts.reduce((sum, p) => sum + countWords(getPostParagraphs(p).join(" ")), 0);

  statPublished.textContent = String(published.length);
  statDrafts.textContent = String(drafts.length);
  statTrash.textContent = String(trash.length);
  statCategories.textContent = String(categories.length);
  statWords.textContent = totalWords.toLocaleString();

  categorySuggestions.innerHTML = "";
  const currentFilter = adminCategoryFilter.value || "All";
  adminCategoryFilter.innerHTML = `<option value="All">All Categories</option>`;
  categories.forEach((cat) => {
    const opt = document.createElement("option");
    opt.value = cat;
    categorySuggestions.appendChild(opt);

    const filterOpt = document.createElement("option");
    filterOpt.value = cat;
    filterOpt.textContent = cat;
    adminCategoryFilter.appendChild(filterOpt);
  });
  adminCategoryFilter.value = categories.includes(currentFilter) ? currentFilter : "All";

  dashboardRecentList.innerHTML = "";
  const recent = published.slice(0, 5);
  if (recent.length === 0) {
    dashboardRecentList.innerHTML = `<div class="empty-state">No published posts yet.</div>`;
  } else {
    recent.forEach((post) => dashboardRecentList.appendChild(buildPostRow(post, "published")));
  }

  const term = adminSearchInput.value.trim().toLowerCase();
  const catFilter = adminCategoryFilter.value;
  const filteredPublished = published.filter((post) => {
    const cat = post.category || "General";
    const matchesCat = catFilter === "All" || cat === catFilter;
    const hay = `${post.title || ""} ${cat} ${post.summary || ""}`.toLowerCase();
    return matchesCat && (!term || hay.includes(term));
  });

  adminPostsList.innerHTML = "";
  if (filteredPublished.length === 0) {
    adminPostsList.innerHTML = `<div class="empty-state">No matching published posts.</div>`;
  } else {
    filteredPublished.forEach((post) => adminPostsList.appendChild(buildPostRow(post, "published")));
  }

  adminDraftsList.innerHTML = "";
  if (drafts.length === 0) {
    adminDraftsList.innerHTML = `<div class="empty-state">No drafts saved.</div>`;
  } else {
    drafts.forEach((post) => adminDraftsList.appendChild(buildPostRow(post, "draft")));
  }

  adminTrashList.innerHTML = "";
  if (trash.length === 0) {
    adminTrashList.innerHTML = `<div class="empty-state">Trash is empty.</div>`;
  } else {
    trash.forEach((post) => adminTrashList.appendChild(buildPostRow(post, "trash")));
  }

  adminCategoriesList.innerHTML = "";
  if (categories.length === 0) {
    adminCategoriesList.innerHTML = `<div class="empty-state">No categories yet.</div>`;
  } else {
    categories.forEach((cat) => {
      const catPosts = activePosts.filter((p) => (p.category || "General").trim() === cat);
      const row = document.createElement("div");
      row.className = "admin-post-row";

      const meta = document.createElement("div");
      meta.className = "admin-post-meta";

      const title = document.createElement("div");
      title.className = "admin-post-title";
      title.textContent = cat;

      const count = document.createElement("span");
      count.className = "meta";
      count.textContent = `${catPosts.length} ${catPosts.length === 1 ? "post" : "posts"}`;

      meta.append(title, count);

      const renameBtn = document.createElement("button");
      renameBtn.type = "button";
      renameBtn.className = "nav-btn";
      renameBtn.textContent = "Rename";
      renameBtn.addEventListener("click", async () => {
        const nextName = window.prompt(`Rename category "${cat}" to:`, cat);
        if (!nextName || !nextName.trim() || nextName.trim() === cat) return;
        const clean = nextName.trim();
        await Promise.all(catPosts.map((p) => updateDoc(doc(db, "posts", p.id), { category: clean, updatedAt: serverTimestamp() })));
        showToast(`Renamed "${cat}" to "${clean}".`);
        await loadPosts();
        refreshHomePreview();
      });

      row.append(meta, renameBtn);
      adminCategoriesList.appendChild(row);
    });
  }

  adminMediaGrid.innerHTML = "";
  const mediaPosts = activePosts.filter((p) => isSafeHttpUrl(p.imageUrl));
  if (mediaPosts.length === 0) {
    adminMediaGrid.innerHTML = `<div class="empty-state" style="grid-column: 1 / -1;">No cover images found on your posts yet.</div>`;
  } else {
    mediaPosts.forEach((post) => {
      const card = document.createElement("div");
      card.className = "admin-media-card";

      const img = document.createElement("img");
      img.src = post.imageUrl;
      img.alt = post.title || "Cover image";

      const body = document.createElement("div");
      body.className = "admin-media-body";

      const title = document.createElement("div");
      title.className = "meta";
      title.textContent = post.title || "Untitled";

      const copyBtn = document.createElement("button");
      copyBtn.type = "button";
      copyBtn.className = "nav-btn";
      copyBtn.textContent = "Copy Image URL";
      copyBtn.addEventListener("click", () => copyText(post.imageUrl, "Image URL copied."));

      body.append(title, copyBtn);
      card.append(img, body);
      adminMediaGrid.appendChild(card);
    });
  }
}

async function loadPosts() {
  if (!isAdminSignedIn) return;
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
      .sort((a, b) => getTimestampMs(b) - getTimestampMs(a));
    renderAllViews();
  } catch (err) {
    console.error("Error loading posts:", err);
    showToast(`Load failed: ${err.code || err.message}`);
  }
}

adminLoginForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  adminLoginBtn.disabled = true;
  manualSignInInProgress = true;
  adminLoginMsg.textContent = "Signing in...";
  try {
    const email = adminEmail.value.trim();
    const password = adminPassword.value;
    const cred = await signInWithEmailAndPassword(auth, email, password);

    if (EXPECTED_ADMIN_UID && cred.user.uid !== EXPECTED_ADMIN_UID) {
      await signOut(auth);
      adminLoginMsg.textContent = `Account UID (${cred.user.uid}) does not match ADMIN_UID (${EXPECTED_ADMIN_UID}).`;
      showLoggedOutView();
      return;
    }

    showLoggedInView(cred.user);
    await loadPosts();
  } catch (err) {
    console.error("Admin login error:", err);
    adminLoginMsg.textContent = `Sign in failed (${err.code || "error"}): ${err.message}`;
  } finally {
    manualSignInInProgress = false;
    adminLoginBtn.disabled = false;
  }
});

adminLogoutBtn?.addEventListener("click", async () => {
  await signOut(auth);
  adminPassword.value = "";
});

createImageUrl?.addEventListener("input", () => syncImagePreview(createImageUrl.value, createPreviewWrap, createPreviewImg));
createClearImgBtn?.addEventListener("click", () => {
  createImageUrl.value = "";
  syncImagePreview("", createPreviewWrap, createPreviewImg);
});
createContent?.addEventListener("input", () => updateWordReadout(createContent, createWordCount));
createResetBtn?.addEventListener("click", () => {
  createPostForm.reset();
  syncImagePreview("", createPreviewWrap, createPreviewImg);
  updateWordReadout(createContent, createWordCount);
  createMsg.textContent = "";
});

createPostForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!isAdminSignedIn) return;
  const title = createTitle.value.trim();
  const category = createCategory.value.trim() || "General";
  const summary = createSummary.value.trim();
  const status = createStatus.value;
  const imageUrl = createImageUrl.value.trim();
  const content = createContent.value.trim();

  if (!title || !content) {
    createMsg.textContent = "Title and content are required.";
    return;
  }
  if (imageUrl && !isSafeHttpUrl(imageUrl)) {
    createMsg.textContent = "Image URL must start with http:// or https://.";
    return;
  }

  createSubmitBtn.disabled = true;
  createMsg.textContent = "Saving post...";
  try {
    await addDoc(collection(db, "posts"), {
      title,
      category,
      summary,
      status,
      deleted: false,
      imageUrl,
      content,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    createPostForm.reset();
    syncImagePreview("", createPreviewWrap, createPreviewImg);
    updateWordReadout(createContent, createWordCount);
    createMsg.textContent = status === "draft" ? "Saved to Drafts." : "Published live!";
    showToast(status === "draft" ? "Draft saved." : "Post published.");
    await loadPosts();
    refreshHomePreview();
  } catch (err) {
    createMsg.textContent = `Save failed (${err.code || "error"}): ${err.message}`;
  } finally {
    createSubmitBtn.disabled = false;
  }
});

readerEditImageUrl?.addEventListener("input", () => syncImagePreview(readerEditImageUrl.value, readerEditPreviewWrap, readerEditPreviewImg));
readerClearImgBtn?.addEventListener("click", () => {
  readerEditImageUrl.value = "";
  syncImagePreview("", readerEditPreviewWrap, readerEditPreviewImg);
});
readerEditContent?.addEventListener("input", () => updateWordReadout(readerEditContent, readerEditWordCount));
readerCloseEditBtn?.addEventListener("click", closeEditModal);
readerCancelEditBtn?.addEventListener("click", closeEditModal);
readerEditDialog?.addEventListener("click", (e) => {
  if (e.target === readerEditDialog) closeEditModal();
});

readerEditForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!isAdminSignedIn) return;
  const id = readerEditId.value;
  const title = readerEditTitle.value.trim();
  const category = readerEditCategory.value.trim() || "General";
  const summary = readerEditSummary.value.trim();
  const status = readerEditStatus.value;
  const imageUrl = readerEditImageUrl.value.trim();
  const content = readerEditContent.value.trim();

  if (!title || !content) {
    readerEditMsg.textContent = "Title and content cannot be empty.";
    return;
  }
  if (imageUrl && !isSafeHttpUrl(imageUrl)) {
    readerEditMsg.textContent = "Image URL must start with http:// or https://.";
    return;
  }

  readerSaveEditBtn.disabled = true;
  readerEditMsg.textContent = "Saving changes...";
  try {
    await updateDoc(doc(db, "posts", id), {
      title,
      category,
      summary,
      status,
      deleted: false,
      imageUrl,
      content,
      updatedAt: serverTimestamp()
    });
    closeEditModal();
    showToast("Post updated.");
    await loadPosts();
    refreshHomePreview();
  } catch (err) {
    readerEditMsg.textContent = `Save failed (${err.code || "error"}): ${err.message}`;
  } finally {
    readerSaveEditBtn.disabled = false;
  }
});

reshareCloseBtn?.addEventListener("click", () => reshareDialog.close());
reshareDialog?.addEventListener("click", (e) => {
  if (e.target === reshareDialog) reshareDialog.close();
});
reshareCopyBtn?.addEventListener("click", () => copyText(reshareUrlInput.value, "Share link copied."));
reshareBumpBtn?.addEventListener("click", async () => {
  if (!activeResharePost) return;
  reshareMsg.textContent = "Resharing to top of feed...";
  try {
    await updateDoc(doc(db, "posts", activeResharePost.id), {
      status: "published",
      deleted: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    reshareMsg.textContent = "Post reshared to the top!";
    showToast("Reshared to top of feed.");
    await loadPosts();
    refreshHomePreview();
  } catch (err) {
    reshareMsg.textContent = `Reshare failed (${err.code || "error"}): ${err.message}`;
  }
});

emptyTrashBtn?.addEventListener("click", async () => {
  const trash = posts.filter((p) => getPostStatus(p) === "trash");
  if (trash.length === 0) return;
  if (!window.confirm(`Permanently delete all ${trash.length} post(s) in Trash?`)) return;
  await Promise.all(trash.map((p) => deleteDoc(doc(db, "posts", p.id))));
  showToast("Trash emptied.");
  await loadPosts();
  refreshHomePreview();
});

adminSearchInput?.addEventListener("input", renderAllViews);
adminCategoryFilter?.addEventListener("change", renderAllViews);
sidebarRefreshBtn?.addEventListener("click", async () => {
  await loadPosts();
  refreshHomePreview();
  showToast("Data refreshed.");
});

exportJsonBtn?.addEventListener("click", () => {
  const dataStr = JSON.stringify(posts, null, 2);
  const blob = new Blob([dataStr], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `daily-blog-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  settingsMsg.textContent = `Exported ${posts.length} posts.`;
});

copyBlogUrlBtn?.addEventListener("click", () => {
  const base = new URL("./index.html", window.location.href).href;
  copyText(base, "Public blog URL copied.");
  settingsMsg.textContent = `Copied: ${base}`;
});

showLoggedOutView();

onAuthStateChanged(auth, async (user) => {
  if (manualSignInInProgress) return;
  if (isAuthorizedAdmin(user)) {
    showLoggedInView(user);
    await loadPosts();
  } else {
    if (user && EXPECTED_ADMIN_UID) {
      await signOut(auth);
      adminLoginMsg.textContent = `Signed in as ${user.uid}, which is not authorized as admin.`;
    }
    showLoggedOutView();
  }
});