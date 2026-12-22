(function () {
  const DATA = window.TRACEALYZER_DATA;
  const posterGrid = document.getElementById("posterGrid");
  const emptyState = document.getElementById("emptyState");
  const searchInput = document.getElementById("searchInput");
  const clearSearchBtn = document.getElementById("clearSearch");
  const searchStatus = document.getElementById("searchStatus");
  const autoExpandSearch = document.getElementById("autoExpandSearch");
  const inspectorBox = document.getElementById("inspectorBox");
  const searchResultsList = document.getElementById("searchResultsList");
  const totalCountEl = document.getElementById("totalCount");
  const themeToggle = document.getElementById("themeToggle");

  let activeCat = "all";
  let activeRow = null;
  let activeItemName = null;

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function copyText(text, btn) {
    const done = () => {
      const old = btn.textContent;
      btn.textContent = "Copied!";
      setTimeout(() => { btn.textContent = old; }, 1400);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
    } else {
      fallbackCopy(text, done);
    }
  }

  function fallbackCopy(text, cb) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); } catch (_) {}
    document.body.removeChild(ta);
    cb();
  }

  function buildDetailMarkup(sectionTitle, item, showClose) {
    const closeHtml = showClose
      ? `<button type="button" class="btn btn-sm close-insp-btn">Close</button>`
      : "";
    return `
      <div class="inspector-head">
        <div>
          <span class="badge">${escapeHtml(sectionTitle)}</span>
          <code class="api-signature">${escapeHtml(item.name)}</code>
        </div>
        ${closeHtml}
      </div>
      <div class="detail-grid">
        <div class="detail-block">
          <h4>Summary</h4>
          <p>${escapeHtml(item.short)}</p>
          <h4>Real-World Example</h4>
          <p>${escapeHtml(item.realWorld)}</p>
          <div class="pitfall-box">
            <strong>Beginner Note / Pitfall:</strong> ${escapeHtml(item.pitfall)}
          </div>
        </div>
        <div class="detail-block">
          <h4>Implementation</h4>
          <div class="code-shell">
            <div class="code-bar">
              <span>${escapeHtml(item.lang)}</span>
              <button type="button" class="copy-btn">Copy</button>
            </div>
            <pre><code>${escapeHtml(item.code)}</code></pre>
          </div>
        </div>
      </div>
    `;
  }

  function wireDetailInteractions(container, rawCode, onClose) {
    const copyBtn = container.querySelector(".copy-btn");
    if (copyBtn) {
      copyBtn.addEventListener("click", () => copyText(rawCode, copyBtn));
    }
    const closeBtn = container.querySelector(".close-insp-btn");
    if (closeBtn && onClose) {
      closeBtn.addEventListener("click", onClose);
    }
  }

  function openInspector(sectionTitle, item, rowEl) {
    if (activeRow) activeRow.classList.remove("active");
    if (rowEl) {
      rowEl.classList.add("active");
      activeRow = rowEl;
    }
    activeItemName = item.name;
    inspectorBox.innerHTML = buildDetailMarkup(sectionTitle, item, true);
    inspectorBox.classList.remove("hidden");
    wireDetailInteractions(inspectorBox, item.code, () => {
      inspectorBox.classList.add("hidden");
      if (activeRow) activeRow.classList.remove("active");
      activeRow = null;
      activeItemName = null;
    });
    inspectorBox.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function matchesQuery(sectionTitle, item, q) {
    if (!q) return true;
    const hay = [
      sectionTitle,
      item.name,
      item.short,
      item.realWorld,
      item.code,
      item.pitfall,
      item.lang
    ].join(" ").toLowerCase();
    return q.split(/\s+/).every(tok => hay.includes(tok));
  }

  function render() {
    const q = searchInput.value.trim().toLowerCase();
    clearSearchBtn.classList.toggle("hidden", !q);
    posterGrid.innerHTML = "";
    searchResultsList.innerHTML = "";

    let totalMatches = 0;
    const matchedEntries = [];

    DATA.sections.forEach(sec => {
      if (activeCat !== "all" && sec.group !== activeCat) return;
      const filtered = sec.items.filter(item => matchesQuery(sec.title, item, q));
      if (!filtered.length) return;

      const block = document.createElement("section");
      block.className = "cat-block";
      block.innerHTML = `
        <div class="cat-header">
          <h2>${escapeHtml(sec.title)}</h2>
          <span class="cat-count">(${filtered.length})</span>
        </div>
      `;

      const list = document.createElement("div");
      list.className = "item-list";

      filtered.forEach(item => {
        totalMatches++;
        matchedEntries.push({ sectionTitle: sec.title, item });

        const row = document.createElement("button");
        row.type = "button";
        row.className = "item-row" + (activeItemName === item.name ? " active" : "");
        row.innerHTML = `
          <span class="item-name">${escapeHtml(item.name)}</span>
          <span class="item-desc">${escapeHtml(item.short)}</span>
        `;
        row.addEventListener("click", () => openInspector(sec.title, item, row));
        if (activeItemName === item.name) activeRow = row;
        list.appendChild(row);
      });

      block.appendChild(list);
      posterGrid.appendChild(block);
    });

    emptyState.classList.toggle("hidden", totalMatches > 0);

    // When searching, show matching Real-World Examples & Implementations right away
    if (q && autoExpandSearch.checked && matchedEntries.length > 0) {
      const cap = 15;
      const shown = matchedEntries.slice(0, cap);
      searchResultsList.classList.remove("hidden");
      inspectorBox.classList.add("hidden");

      const heading = document.createElement("div");
      heading.className = "eyebrow";
      heading.style.paddingLeft = "4px";
      heading.textContent = matchedEntries.length > cap
        ? `Showing top ${cap} of ${matchedEntries.length} matching implementations (refine search or click any row in the poster below)`
        : `${matchedEntries.length} matching implementation${matchedEntries.length === 1 ? "" : "s"}`;
      searchResultsList.appendChild(heading);

      shown.forEach(({ sectionTitle, item }) => {
        const card = document.createElement("article");
        card.className = "card inspector-card";
        card.innerHTML = buildDetailMarkup(sectionTitle, item, false);
        wireDetailInteractions(card, item.code);
        searchResultsList.appendChild(card);
      });
    } else {
      searchResultsList.classList.add("hidden");
    }

    searchStatus.textContent = q
      ? `Found ${totalMatches} item${totalMatches === 1 ? "" : "s"} matching "${searchInput.value.trim()}".`
      : "Click any item below to view its real-world example & full implementation, or type to search across all code & scenarios.";
  }

  function renderRecipes() {
    const el = document.getElementById("tab-recipes");
    el.innerHTML = "";
    DATA.recipes.forEach(r => {
      const card = document.createElement("article");
      card.className = "card recipe-card";
      card.innerHTML = `
        <div class="eyebrow" style="color:var(--accent)">RECIPE ${escapeHtml(r.num)}</div>
        <h3>${escapeHtml(r.title)}</h3>
        <p class="recipe-goal">${escapeHtml(r.goal)}</p>
        <ol class="recipe-steps">
          ${r.steps.map(s => `<li>${escapeHtml(s)}</li>`).join("")}
        </ol>
      `;
      el.appendChild(card);
    });
  }

  function renderDecoder() {
    const colorEl = document.getElementById("colorLegend");
    colorEl.innerHTML = "";
    DATA.labelColors.forEach(c => {
      const row = document.createElement("div");
      row.className = "color-row";
      row.innerHTML = `
        <span class="swatch" style="background:${escapeHtml(c.hex)}"></span>
        <strong style="min-width:130px">${escapeHtml(c.name)}</strong>
        <span style="color:var(--muted)">${escapeHtml(c.desc)}</span>
      `;
      colorEl.appendChild(row);
    });

    const scEl = document.getElementById("shortcutList");
    scEl.innerHTML = "";
    DATA.shortcuts.forEach(([key, desc]) => {
      const row = document.createElement("div");
      row.className = "shortcut-row";
      row.innerHTML = `
        <kbd>${escapeHtml(key)}</kbd>
        <span style="color:var(--muted);text-align:right">${escapeHtml(desc)}</span>
      `;
      scEl.appendChild(row);
    });

    const presetEl = document.getElementById("presetGrid");
    presetEl.innerHTML = "";
    DATA.presets.forEach(([title, desc]) => {
      const box = document.createElement("div");
      box.className = "preset-box";
      box.innerHTML = `
        <div style="font-weight:700;margin-bottom:4px">${escapeHtml(title)}</div>
        <div style="color:var(--muted)">${escapeHtml(desc)}</div>
      `;
      presetEl.appendChild(box);
    });
  }

  // Tabs
  document.querySelectorAll(".tab-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const tab = btn.dataset.tab;
      document.querySelectorAll(".tab-btn").forEach(b => b.classList.toggle("active", b === btn));
      document.getElementById("tab-poster").classList.toggle("hidden", tab !== "poster");
      document.getElementById("posterControls").classList.toggle("hidden", tab !== "poster");
      document.getElementById("tab-recipes").classList.toggle("hidden", tab !== "recipes");
      document.getElementById("tab-decoder").classList.toggle("hidden", tab !== "decoder");
      if (tab !== "poster") {
        inspectorBox.classList.add("hidden");
        searchResultsList.classList.add("hidden");
      } else {
        render();
      }
    });
  });

  // Category pills
  document.querySelectorAll(".cat-pill").forEach(btn => {
    btn.addEventListener("click", () => {
      activeCat = btn.dataset.cat;
      document.querySelectorAll(".cat-pill").forEach(b => b.classList.toggle("active", b === btn));
      render();
    });
  });

  // Search listeners
  searchInput.addEventListener("input", render);
  autoExpandSearch.addEventListener("change", render);
  clearSearchBtn.addEventListener("click", () => {
    searchInput.value = "";
    searchInput.focus();
    render();
  });

  // Theme toggle
  function applyTheme(dark) {
    document.documentElement.classList.toggle("dark", dark);
    themeToggle.textContent = dark ? "Light Mode" : "Dark Mode";
    try { localStorage.setItem("tz_cookbook_theme", dark ? "dark" : "light"); } catch (_) {}
  }

  let initialDark = false;
  try {
    const saved = localStorage.getItem("tz_cookbook_theme");
    if (saved === "dark") initialDark = true;
  } catch (_) {}
  applyTheme(initialDark);

  themeToggle.addEventListener("click", () => {
    applyTheme(!document.documentElement.classList.contains("dark"));
  });

  // Init
  const total = DATA.sections.reduce((sum, s) => sum + s.items.length, 0);
  totalCountEl.textContent = total;
  renderRecipes();
  renderDecoder();
  render();
})();
