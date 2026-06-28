// app.js — 讀 data.json，渲染計數器 + 卡片牆 + 詳情彈窗
(function () {
  const $ = (sel) => document.querySelector(sel);
  const PH = '<span class="ph">🐧</span>'; // 預設圖

  const fmtMoney = (n) => "NT$ " + Number(n).toLocaleString("zh-Hant");

  async function init() {
    let data;
    try {
      const res = await fetch("data.json", { cache: "no-store" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      data = await res.json();
    } catch (e) {
      showEmpty();
      return;
    }

    const pingus = Array.isArray(data.pingus) ? data.pingus : [];
    if (pingus.length === 0) {
      showEmpty();
      return;
    }

    // 計數器
    $("#count").textContent = data.count ?? pingus.length;
    if (typeof data.totalSpent === "number" && data.totalSpent > 0) {
      $("#egg").textContent = `🍜 總共花了 ${fmtMoney(data.totalSpent)} 養牠們`;
    }

    // 卡片牆
    const grid = $("#grid");
    grid.innerHTML = "";
    pingus.forEach((p, i) => {
      const card = document.createElement("div");
      card.className = "card";
      card.tabIndex = 0;
      card.setAttribute("role", "button");
      card.setAttribute("aria-label", p.name);
      card.innerHTML = `
        <div class="card-img-wrap">${imgTag(p)}</div>
        <div class="card-name">${esc(p.name)}</div>`;
      // 圖片載入失敗 → 換成預設圖（用 JS 掛事件，避免 inline 屬性引號問題）
      const cardImg = card.querySelector(".card-img-wrap img");
      if (cardImg) cardImg.addEventListener("error", () => { cardImg.parentNode.innerHTML = PH; });
      const open = () => openModal(p);
      card.addEventListener("click", open);
      card.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); open(); }
      });
      grid.appendChild(card);
    });
  }

  function imgTag(p) {
    if (!p.image) return PH;
    return `<img src="${esc(p.image)}" alt="${esc(p.name)}" loading="lazy">`;
  }

  // ===== 彈窗 =====
  const modal = () => $("#modal");
  function openModal(p) {
    const img = $("#modal-img");
    if (p.image) {
      img.src = p.image; img.alt = p.name; img.style.display = "";
      img.onerror = () => { img.style.display = "none"; $(".modal-img-wrap").innerHTML = PH; };
    } else {
      img.style.display = "none";
      $(".modal-img-wrap").innerHTML = PH;
    }
    $("#modal-name").textContent = p.name;

    // 購買資訊（保留 Notion 上的超連結）
    const pRow = $("#meta-purchase");
    if (p.purchaseInfo) {
      const dd = $("#modal-purchase");
      if (p.purchaseUrl) {
        dd.innerHTML =
          `<a href="${esc(p.purchaseUrl)}" target="_blank" rel="noopener">${esc(p.purchaseInfo)}</a>`;
      } else {
        dd.textContent = p.purchaseInfo;
      }
      pRow.hidden = false;
    } else {
      pRow.hidden = true;
    }

    toggleRow("#meta-price", "#modal-price", typeof p.price === "number" ? fmtMoney(p.price) : null);

    modal().hidden = false;
    document.body.style.overflow = "hidden";
  }
  function closeModal() {
    modal().hidden = true;
    document.body.style.overflow = "";
    // 還原圖片容器（避免 onerror 把它清成預設圖後殘留）
    const wrap = $(".modal-img-wrap");
    if (!wrap.querySelector("img")) wrap.innerHTML = '<img id="modal-img" alt="" />';
  }
  function toggleRow(rowSel, valSel, value) {
    const row = $(rowSel);
    if (value) { $(valSel).textContent = value; row.hidden = false; }
    else { row.hidden = true; }
  }

  function showEmpty() {
    $("#grid").hidden = true;
    $("#counter").hidden = true;
    $("#empty").hidden = false;
  }

  // ===== 工具 =====
  function esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  // 事件：關閉彈窗
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-close]")) closeModal();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !modal().hidden) closeModal();
  });

  init();
})();
