const API_BASE = 'https://tlb-badminton.onrender.com/api';
const formatVND = (val) => Number(val || 0).toLocaleString('vi-VN') + ' ₫';

let CURRENT_PRODUCT = null;
let SELECTED_VARIANT = null;
let SELECTED_RATING = 5;

function getCurrentUser() {
  try {
    return JSON.parse(localStorage.getItem('tlb_user'));
  } catch {
    return null;
  }
}

async function initProductDetail() {
  const params = new URLSearchParams(window.location.search);
  const slug = params.get('slug');

  if (!slug) {
    document.getElementById('pd-container').innerHTML =
      '<p>Không tìm thấy mã sản phẩm. <a href="index.html">Quay lại trang chủ</a></p>';
    return;
  }

  try {
    const res = await fetch(`${API_BASE}/products/${encodeURIComponent(slug)}`);
    const result = await res.json();
    const product = result.data || result;

    if (!product || !product._id) {
      document.getElementById('pd-container').innerHTML =
        '<p>Sản phẩm không tồn tại hoặc đã ngừng kinh doanh.</p>';
      return;
    }

    CURRENT_PRODUCT = product;
    document.title = `${product.name} - TLB Badminton`;
    renderProductDetail(product);
    loadProductReviews(product._id);
  } catch (err) {
    document.getElementById('pd-container').innerHTML =
      `<p style="color:red;">Lỗi tải chi tiết sản phẩm: ${err.message}</p>`;
  }
}

function renderProductDetail(product) {
  const images = product.images?.length ? product.images : ['https://placehold.co/500x500?text=TLB+Badminton'];
  const variants = product.variants || [];
  SELECTED_VARIANT = variants.find(v => (v.stock ?? 0) > 0) || variants[0] || {};

  const container = document.getElementById('pd-container');
  container.innerHTML = `
    <div class="pd-gallery">
      <img id="pd-main-img" src="${images[0]}" alt="${product.name}" />
      ${images.length > 1 ? `
        <div class="pd-thumbs">
          ${images.map((img, idx) => `
            <img src="${img}" class="${idx === 0 ? 'active' : ''}" onclick="changeMainImage('${img}', this)" />
          `).join('')}
        </div>
      ` : ''}
    </div>

    <div>
      <h1 class="pd-title">${product.name}</h1>
      <div class="pd-meta">
        Mã SKU đang chọn: <strong id="pd-sku-text">${SELECTED_VARIANT.sku || 'N/A'}</strong> •
        Tình trạng: <strong id="pd-stock-text">${(SELECTED_VARIANT.stock ?? 0) > 0 ? `Còn ${SELECTED_VARIANT.stock} sản phẩm` : 'Tạm hết hàng'}</strong>
      </div>

      <div class="pd-price-box">
        <span class="pd-sale-price" id="pd-price-text">0 ₫</span>
        <span class="pd-old-price hidden" id="pd-old-price-text">0 ₫</span>
      </div>

      <span class="sku-label">Chọn phân loại / Phiên bản (SKU):</span>
      <div class="sku-list" id="sku-buttons">
        ${variants.map((v, idx) => `
          <button type="button"
            class="sku-chip ${v.sku === SELECTED_VARIANT.sku ? 'active' : ''}"
            ${(v.stock ?? 0) <= 0 ? 'disabled' : ''}
            onclick="selectVariant(${idx}, this)">
            ${v.sku} ${(v.attributes?.weight || v.attributes?.size) ? `(${v.attributes.weight || v.attributes.size})` : ''}
          </button>
        `).join('')}
      </div>

      <div class="qty-row">
        <span style="font-size:14px; font-weight:700;">Số lượng:</span>
        <div class="qty-control">
          <button type="button" onclick="adjustQty(-1)">−</button>
          <input type="number" id="pd-qty" value="1" min="1" max="${SELECTED_VARIANT.stock || 1}" />
          <button type="button" onclick="adjustQty(1)">+</button>
        </div>
      </div>

      <button type="button" id="pd-add-btn" class="checkout-btn" style="padding:14px; font-size:16px;" onclick="addSelectedSkuToCart()">
        🛒 THÊM VÀO GIỎ HÀNG
      </button>

      <div class="pd-desc">
        <strong>Mô tả chi tiết sản phẩm:</strong>
        <p style="margin-top:6px;">${product.description || 'Sản phẩm cầu lông chính hãng phân phối tại TLB Badminton. Bảo hành chính hãng, hỗ trợ đan cước theo yêu cầu.'}</p>
      </div>
    </div>
  `;

  updateVariantDisplay();
}

function changeMainImage(src, thumbEl) {
  document.getElementById('pd-main-img').src = src;
  document.querySelectorAll('.pd-thumbs img').forEach(el => el.classList.remove('active'));
  thumbEl.classList.add('active');
}

function selectVariant(index, btnEl) {
  SELECTED_VARIANT = CURRENT_PRODUCT.variants[index];
  document.querySelectorAll('.sku-chip').forEach(el => el.classList.remove('active'));
  btnEl.classList.add('active');
  document.getElementById('pd-qty').value = 1;
  updateVariantDisplay();
}

function updateVariantDisplay() {
  const v = SELECTED_VARIANT || {};
  const basePrice = Number(v.price?.$numberDecimal || v.price || 0);
  const salePrice = Number(v.salePrice?.$numberDecimal || v.salePrice || basePrice);
  const stock = v.stock ?? 0;

  document.getElementById('pd-sku-text').textContent = v.sku || 'N/A';
  document.getElementById('pd-stock-text').textContent = stock > 0 ? `Còn ${stock} sản phẩm` : 'Hết hàng';
  document.getElementById('pd-price-text').textContent = formatVND(salePrice);

  const oldEl = document.getElementById('pd-old-price-text');
  if (basePrice > salePrice) {
    oldEl.textContent = formatVND(basePrice);
    oldEl.classList.remove('hidden');
  } else {
    oldEl.classList.add('hidden');
  }

  const qtyInput = document.getElementById('pd-qty');
  qtyInput.max = Math.max(1, stock);

  const addBtn = document.getElementById('pd-add-btn');
  addBtn.disabled = stock <= 0;
  addBtn.textContent = stock > 0 ? '🛒 THÊM VÀO GIỎ HÀNG' : 'TẠM HẾT HÀNG';
}

function adjustQty(delta) {
  const input = document.getElementById('pd-qty');
  const max = Number(input.max) || 1;
  let val = (Number(input.value) || 1) + delta;
  if (val < 1) val = 1;
  if (val > max) val = max;
  input.value = val;
}

async function addSelectedSkuToCart() {
  const user = getCurrentUser();
  if (!user) {
    alert('Vui lòng đăng nhập ở Trang chủ trước khi thêm sản phẩm vào giỏ hàng!');
    window.location.href = 'index.html';
    return;
  }

  const qty = Number(document.getElementById('pd-qty').value) || 1;
  try {
    const res = await fetch(`${API_BASE}/carts/add`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: user._id,
        productId: CURRENT_PRODUCT._id,
        sku: SELECTED_VARIANT.sku,
        quantity: qty
      })
    });
    const data = await res.json();
    if (data.success) {
      alert(`Đã thêm ${qty} sản phẩm (${SELECTED_VARIANT.sku}) vào giỏ hàng!`);
    } else {
      alert(data.message || 'Không thể thêm vào giỏ hàng.');
    }
  } catch (err) {
    alert('Lỗi kết nối giỏ hàng: ' + err.message);
  }
}

/* ================= ĐÁNH GIÁ SAO (REVIEWS) ================= */
function setRating(stars) {
  SELECTED_RATING = stars;
  document.querySelectorAll('#star-picker .star-btn').forEach((btn, idx) => {
    btn.classList.toggle('active', idx < stars);
  });
}

async function loadProductReviews(productId) {
  const listEl = document.getElementById('review-list');
  try {
    const res = await fetch(`${API_BASE}/reviews/product/${productId}`);
    const result = await res.json();
    const reviews = result.data || result || [];

    if (!reviews.length) {
      listEl.innerHTML = '<p style="color:var(--text-muted); font-size:14px;">Chưa có đánh giá nào cho sản phẩm này. Hãy là người đầu tiên nhận xét!</p>';
      return;
    }

    listEl.innerHTML = reviews.map(r => {
      const author = r.userId?.fullName || r.userName || 'Khách hàng TLB';
      const stars = '★'.repeat(r.rating || 5) + '☆'.repeat(5 - (r.rating || 5));
      const dateStr = r.createdAt ? new Date(r.createdAt).toLocaleDateString('vi-VN') : '';
      return `
        <div class="review-item">
          <div style="display:flex; justify-content:space-between; margin-bottom:4px;">
            <strong>${author}</strong>
            <small style="color:var(--text-muted);">${dateStr}</small>
          </div>
          <div style="color:#f59e0b; font-size:15px; margin-bottom:4px;">${stars}</div>
          <p style="font-size:14px; color:#334155;">${r.comment || ''}</p>
        </div>
      `;
    }).join('');
  } catch (err) {
    listEl.innerHTML = `<p style="color:red; font-size:13px;">Không tải được đánh giá: ${err.message}</p>`;
  }
}

async function submitProductReview(event) {
  event.preventDefault();
  const user = getCurrentUser();
  if (!user) {
    alert('Vui lòng đăng nhập để gửi đánh giá sản phẩm!');
    window.location.href = 'index.html';
    return;
  }

  const comment = document.getElementById('review-comment').value.trim();
  if (!comment) return;

  try {
    const res = await fetch(`${API_BASE}/reviews`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        productId: CURRENT_PRODUCT._id,
        userId: user._id,
        rating: SELECTED_RATING,
        comment
      })
    });
    const data = await res.json();
    if (data.success || res.ok) {
      alert('Cảm ơn bạn đã gửi đánh giá!');
      document.getElementById('review-comment').value = '';
      setRating(5);
      loadProductReviews(CURRENT_PRODUCT._id);
    } else {
      alert(data.message || 'Không thể gửi đánh giá lúc này.');
    }
  } catch (err) {
    alert('Lỗi kết nối khi gửi đánh giá: ' + err.message);
  }
}

initProductDetail();