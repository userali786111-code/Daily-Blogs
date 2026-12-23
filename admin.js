// admin.js
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  collection,
  addDoc,
  getDocs,
  updateDoc,
  deleteDoc,
  doc,
  serverTimestamp,
  orderBy,
  query
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { auth, db, ADMIN_UID } from "./firebase-config.js";

const DEFAULT_CATEGORIES = ["General", "Tech", "Guides", "News", "Lifestyle"];

let allPosts = [];
let editingPostId = null;

// --- Helpers ---
function withTimeout(promise, ms = 12000, label = "Request") {
  return Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error(`${label} timed out after ${ms / 1000}s.`)), ms)
    )
  ]);
}

function showMsg(el, text, isError = false) {
  if (!el) return;
  el.textContent = text;
  el.style.color = isError ? "#ef4444" : "#22c55e";
}

function calcReadTime(text) {
  const words = (text || "").trim().split(/\s+/).filter(Boolean).length;
  return { words, readTime: Math.max(1, Math.ceil(words / 200)) };
}

function escapeHtml(str) {
  return String(str || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

// --- Theme Switcher ---
function setupTheme() {
  const saved = localStorage.getItem("dailyblog_theme") || "dark";
  document.documentElement.setAttribute("data-theme", saved);
  document.querySelectorAll("[data-theme-btn]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.themeBtn === saved);
    btn.addEventListener("click", () => {
      const mode = btn.dataset.themeBtn;
      document.documentElement.setAttribute("data-theme", mode);
      localStorage.setItem("dailyblog_theme", mode);
      document.querySelectorAll("[data-theme-btn]").forEach((b) =>
        b.classList.toggle("active", b.dataset.themeBtn === mode)
      );
    });
  });
}

// --- Tabs ---
function switchTab(tabName) {
  document.querySelectorAll(".tab-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.tab === tabName);
  });
  document.querySelectorAll(".tab-panel").forEach((p) => {
    p.classList.toggle("hidden", p.id !== `tab-${tabName}`);
  });
}

// --- Category Dropdown ---
function populateCategorySelect(selectedValue = "General") {
  const select = document.getElementById("post-category");
  const customInput = document.getElementById("post-category-custom");
  if (!select) return;

  const unique = new Set(DEFAULT_CATEGORIES);
  allPosts.forEach((p) => {
    if (p.category && typeof p.category === "string") {
      unique.add(p.category.trim());
    }
  });

  select.innerHTML = "";
  [...unique].sort().forEach((cat) => {
    const opt = document.createElement("option");
    opt.value = cat;
    opt.textContent = cat;
    select.appendChild(opt);
  });

  const newOpt = document.createElement("option");
  newOpt.value = "__new__";
  newOpt.textContent = "+ New Category...";
  select.appendChild(newOpt);

  if (selectedValue && unique.has(selectedValue)) {
    select.value = selectedValue;
    if (customInput) {
      customInput.style.display = "none";
      customInput.value = "";
    }
  } else {
    select.value = "General";
  }

  select.onchange = () => {
    if (!customInput) return;
    if (select.value === "__new__") {
      customInput.style.display = "block";
      customInput.focus();
    } else {
      customInput.style.display = "none";
      customInput.value = "";
    }
  };
}

function getSelectedCategory() {
  const select = document.getElementById("post-category");
  const customInput = document.getElementById("post-category-custom");
  if (!select) return "General";
  if (select.value === "__new__") {
    const typed = (customInput?.value || "").trim();
    if (!typed) throw new Error("Please type a name for your new category.");
    return typed;
  }
  return select.value || "General";
}

// --- Firestore Load ---
async function loadPosts() {
  const postsCol = collection(db, "posts");
  let snap;
  try {
    snap = await withTimeout(
      getDocs(query(postsCol, orderBy("createdAt", "desc"))),
      12000,
      "Loading posts"
    );
  } catch (err) {
    console.warn("Ordered query fallback:", err);
    snap = await withTimeout(getDocs(postsCol), 12000, "Loading posts");
  }

  allPosts = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  populateCategorySelect(document.getElementById("post-category")?.value || "General");
  renderDashboard();
}

// --- Render Dashboard ---
function renderPostList(containerId, posts, mode) {
  const container = document.getElementById(containerId);
  if (!container) return;

  if (!posts.length) {
    container.innerHTML = `<p style="color:var(--muted); font-size:0.9rem;">No posts here yet.</p>`;
    return;
  }

  container.innerHTML = posts
    .map((p) => {
      const cat = escapeHtml(p.category || "General");
      const title = escapeHtml(p.title || "Untitled");
      const words = p.words || calcReadTime(p.content).words;
      const readTime = p.readTime || calcReadTime(p.content).readTime;

      let buttons = "";
      if (mode === "trash") {
        buttons = `
          <button type="button" data-action="restore" data-id="${p.id}">Restore</button>
          <button type="button" class="danger" data-action="delete" data-id="${p.id}">Delete Forever</button>
        `;
      } else {
        const toggleLabel = p.status === "draft" ? "Publish" : "To Draft";
        buttons = `
          <button type="button" data-action="edit" data-id="${p.id}">Edit</button>
          <button type="button" data-action="toggle-status" data-id="${p.id}">${toggleLabel}</button>
          <button type="button" class="danger" data-action="trash" data-id="${p.id}">Trash</button>
        `;
      }

      return `
        <div class="post-item">
          <div>
            <div class="post-meta">${cat} · ${words} words · ${readTime} min read</div>
            <div class="post-title">${title}</div>
          </div>
          <div class="post-actions">${buttons}</div>
        </div>
      `;
    })
    .join("");
}

function renderDashboard() {
  const published = allPosts.filter((p) => p.status === "published");
  const drafts = allPosts.filter((p) => p.status === "draft");
  const trashed = allPosts.filter((p) => p.status === "trash");

  const categories = new Set(DEFAULT_CATEGORIES);
  allPosts.forEach((p) => {
    if (p.category) categories.add(p.category.trim());
  });

  const totalWords = allPosts
    .filter((p) => p.status !== "trash")
    .reduce((sum, p) => sum + (p.words || calcReadTime(p.content).words), 0);

  document.getElementById("stat-published").textContent = published.length;
  document.getElementById("stat-drafts").textContent = drafts.length;
  document.getElementById("stat-trash").textContent = trashed.length;
  document.getElementById("stat-categories").textContent = categories.size;
  document.getElementById("stat-words").textContent = totalWords;

  renderPostList("recent-posts-list", published.slice(0, 5), "published");
  renderPostList("manage-list", published, "published");
  renderPostList("drafts-list", drafts, "draft");
  renderPostList("trash-list", trashed, "trash");

  const catList = document.getElementById("categories-list");
  if (catList) {
    catList.innerHTML = [...categories]
      .sort()
      .map((c) => {
        const count = allPosts.filter((p) => p.status !== "trash" && p.category === c).length;
        return `<span class="cat-chip">${escapeHtml(c)} (${count})</span>`;
      })
      .join("");
  }
}

// --- Form Reset & Edit ---
function clearForm() {
  editingPostId = null;
  document.getElementById("form-heading").textContent = "Add New Post";
  document.getElementById("post-form").reset();
  populateCategorySelect("General");
  document.getElementById("word-read-meta").textContent = "0 words · 1 min read";
  showMsg(document.getElementById("post-msg"), "");
}

function loadPostIntoForm(post) {
  editingPostId = post.id;
  document.getElementById("form-heading").textContent = "Edit Post";
  document.getElementById("post-title").value = post.title || "";
  document.getElementById("post-excerpt").value = post.excerpt || "";
  document.getElementById("post-status").value = post.status === "draft" ? "draft" : "published";
  document.getElementById("post-cover").value = post.coverImage || "";
  document.getElementById("post-content").value = post.content || "";
  populateCategorySelect(post.category || "General");
  const { words, readTime } = calcReadTime(post.content);
  document.getElementById("word-read-meta").textContent = `${words} words · ${readTime} min read`;
  showMsg(document.getElementById("post-msg"), "");
  switchTab("add-post");
}

// --- Event Listeners ---
document.addEventListener("DOMContentLoaded", () => {
  setupTheme();
  populateCategorySelect("General");

  // Tab navigation
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });
  document.getElementById("jump-add-post").addEventListener("click", () => switchTab("add-post"));
  document.getElementById("jump-home-overview").addEventListener("click", () => switchTab("home-overview"));

  // Home Overview iframe controls
  const iframe = document.getElementById("home-preview-iframe");
  const iframeWrap = document.getElementById("iframe-wrap");
  document.getElementById("btn-iframe-desktop").addEventListener("click", () => {
    iframeWrap.style.maxWidth = "100%";
  });
  document.getElementById("btn-iframe-mobile").addEventListener("click", () => {
    iframeWrap.style.maxWidth = "390px";
    iframeWrap.style.margin = "12px auto 0";
  });
  document.getElementById("btn-iframe-reload").addEventListener("click", () => {
    iframe.src = `./index.html?t=${Date.now()}`;
  });

  // Live word count
  document.getElementById("post-content").addEventListener("input", (e) => {
    const { words, readTime } = calcReadTime(e.target.value);
    document.getElementById("word-read-meta").textContent = `${words} words · ${readTime} min read`;
  });

  document.getElementById("btn-clear-form").addEventListener("click", clearForm);
  document.getElementById("btn-refresh").addEventListener("click", () => loadPosts());

  // Login
  document.getElementById("login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = document.getElementById("login-email").value.trim();
    const password = document.getElementById("login-password").value;
    const msgEl = document.getElementById("login-msg");
    const btn = document.getElementById("btn-login");
    btn.disabled = true;
    showMsg(msgEl, "Signing in...");
    try {
      await signInWithEmailAndPassword(auth, email, password);
      showMsg(msgEl, "");
    } catch (err) {
      showMsg(msgEl, `Sign in failed: ${err.code || err.message}`, true);
    } finally {
      btn.disabled = false;
    }
  });

  // Sign Out
  document.getElementById("btn-signout").addEventListener("click", async () => {
    await signOut(auth);
  });

  // Save / Update Post
  document.getElementById("post-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const msgEl = document.getElementById("post-msg");
    const btn = document.getElementById("btn-save-post");
    const user = auth.currentUser;

    if (!user || user.uid !== ADMIN_UID) {
      showMsg(msgEl, "Permission denied: please sign in with the admin account.", true);
      return;
    }

    let category;
    try {
      category = getSelectedCategory();
    } catch (err) {
      showMsg(msgEl, err.message, true);
      return;
    }

    const title = document.getElementById("post-title").value.trim();
    const excerpt = document.getElementById("post-excerpt").value.trim();
    const status = document.getElementById("post-status").value === "draft" ? "draft" : "published";
    const coverImage = document.getElementById("post-cover").value.trim();
    const content = document.getElementById("post-content").value.trim();

    if (!title || !content) {
      showMsg(msgEl, "Title and Content are required.", true);
      return;
    }
    if (coverImage && /^https?:\/\/example\.com/i.test(coverImage)) {
      showMsg(msgEl, "Remove the placeholder example.com URL or leave Cover Image blank.", true);
      return;
    }

    const { words, readTime } = calcReadTime(content);
    const payload = {
      title,
      excerpt: excerpt || content.slice(0, 140),
      category,
      status,
      coverImage,
      content,
      words,
      readTime,
      authorEmail: user.email,
      authorUid: user.uid,
      updatedAt: serverTimestamp()
    };

    btn.disabled = true;
    showMsg(msgEl, "Saving post to Firestore...");

    try {
      if (editingPostId) {
        await withTimeout(updateDoc(doc(db, "posts", editingPostId), payload), 12000, "Updating post");
        showMsg(msgEl, "Post updated in Firestore!");
      } else {
        const ref = await withTimeout(
          addDoc(collection(db, "posts"), { ...payload, createdAt: serverTimestamp() }),
          12000,
          "Saving post"
        );
        showMsg(msgEl, `Post saved to Firestore! (ID: ${ref.id})`);
      }
      await loadPosts();
      if (iframe) iframe.src = `./index.html?t=${Date.now()}`;
      editingPostId = null;
      document.getElementById("form-heading").textContent = "Add New Post";
    } catch (err) {
      console.error("Save error:", err);
      showMsg(msgEl, `Save failed: ${err.code || err.message}`, true);
    } finally {
      btn.disabled = false;
    }
  });

  // Post item actions (Edit / Publish / To Draft / Trash / Restore / Delete Forever)
  document.getElementById("studio-view").addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-action]");
    if (!btn) return;
    const { action, id } = btn.dataset;
    const post = allPosts.find((p) => p.id === id);
    if (!post) return;

    btn.disabled = true;
    try {
      if (action === "edit") {
        loadPostIntoForm(post);
      } else if (action === "toggle-status") {
        const nextStatus = post.status === "draft" ? "published" : "draft";
        await withTimeout(updateDoc(doc(db, "posts", id), { status: nextStatus }), 12000, "Updating status");
        await loadPosts();
      } else if (action === "trash") {
        await withTimeout(updateDoc(doc(db, "posts", id), { status: "trash" }), 12000, "Moving to trash");
        await loadPosts();
      } else if (action === "restore") {
        await withTimeout(updateDoc(doc(db, "posts", id), { status: "draft" }), 12000, "Restoring post");
        await loadPosts();
      } else if (action === "delete") {
        await withTimeout(deleteDoc(doc(db, "posts", id)), 12000, "Deleting post");
        await loadPosts();
      }
    } catch (err) {
      console.error("Action failed:", err);
      alert(`Action failed: ${err.code || err.message}`);
    } finally {
      btn.disabled = false;
    }
  });

  // Auth State Listener
  onAuthStateChanged(auth, async (user) => {
    const loginView = document.getElementById("login-view");
    const studioView = document.getElementById("studio-view");
    const signOutBtn = document.getElementById("btn-signout");

    if (user && user.uid === ADMIN_UID) {
      loginView.classList.add("hidden");
      studioView.classList.remove("hidden");
      signOutBtn.classList.remove("hidden");
      document.getElementById("user-email").textContent = user.email;
      try {
        await loadPosts();
      } catch (err) {
        console.error("Initial load failed:", err);
      }
    } else {
      loginView.classList.remove("hidden");
      studioView.classList.add("hidden");
      signOutBtn.classList.add("hidden");
      if (user && user.uid !== ADMIN_UID) {
        showMsg(
          document.getElementById("login-msg"),
          `Signed in as ${user.email}, which is not the authorized admin UID.`,
          true
        );
      }
    }
  });
});
