const API_BASE = 'https://tlb-badminton.onrender.com/api';
const formatVND = (val) => Number(val || 0).toLocaleString('vi-VN') + ' ₫';

let ALL_PRODUCTS = [];
let MAX_PRICE_FILTER = 10000000;

/* ================= QUẢN LÝ TÀI KHOẢN ================= */
function getCurrentUser() {
  try {
    return JSON.parse(localStorage.getItem('tlb_user'));
  } catch {
    return null;
  }
}

function updateAuthUI() {
  const user = getCurrentUser();
  const btn = document.getElementById('auth-nav-btn');
  if (!btn) return;

  const displayName = user
    ? (user.fullName || user.name || (user.email ? user.email.split('@')[0] : 'Tài khoản'))
    : '';

  btn.style.whiteSpace = 'nowrap';
  btn.innerHTML = user ? `👤 ${displayName} (Thoát)` : `👤 Đăng nhập`;

  let ordersLink = document.getElementById('orders-nav-link');
  if (user) {
    if (!ordersLink) {
      ordersLink = document.createElement('a');
      ordersLink.id = 'orders-nav-link';
      ordersLink.href = 'orders.html';
      ordersLink.className = 'cart-btn';
      ordersLink.style.cssText = 'text-decoration:none; background:#1e293b;';
      ordersLink.textContent = '📦 Đơn hàng';
      btn.parentNode.insertBefore(ordersLink, btn.nextSibling);
    }
  } else if (ordersLink) {
    ordersLink.remove();
  }

  let adminLink = document.getElementById('admin-nav-link');
  if (user && user.role === 'admin') {
    if (!adminLink) {
      adminLink = document.createElement('a');
      adminLink.id = 'admin-nav-link';
      adminLink.href = 'admin.html';
      adminLink.className = 'cart-btn';
      adminLink.style.cssText = 'text-decoration:none; background:#b45309;';
      adminLink.textContent = '⚙️ Quản trị';
      btn.parentNode.insertBefore(adminLink, btn.nextSibling);
    }
  } else if (adminLink) {
    adminLink.remove();
  }
  
}

function handleAuthButtonClick() {
  const user = getCurrentUser();
  if (user) {
    if (confirm(`Bạn muốn đăng xuất khỏi tài khoản "${user.fullName}"?`)) {
      localStorage.removeItem('tlb_user');
      updateAuthUI();
      loadCart();
    }
  } else {
    openAuthModal();
  }
}

function openAuthModal() {
  const modal = document.getElementById('auth-modal');
  if (modal) {
    modal.classList.remove('hidden');
    modal.style.display = 'flex';
  }
}

function closeAuthModal() {
  const modal = document.getElementById('auth-modal');
  if (modal) {
    modal.classList.add('hidden');
    modal.style.display = 'none';
  }
}

function switchAuthTab(tab) {
  const isLogin = tab === 'login';
  document.getElementById('login-form')?.classList.toggle('hidden', !isLogin);
  document.getElementById('register-form')?.classList.toggle('hidden', isLogin);
  document.getElementById('tab-login')?.classList.toggle('active', isLogin);
  document.getElementById('tab-register')?.classList.toggle('active', !isLogin);
  const titleEl = document.getElementById('auth-modal-title');
  if (titleEl) titleEl.textContent = isLogin ? 'ĐĂNG NHẬP TÀI KHOẢN' : 'ĐĂNG KÝ TÀI KHOẢN MỚI';
}

async function submitLogin(event) {
  event.preventDefault();
  const identifier = (document.getElementById('login-email')?.value || '').trim();
  const password = document.getElementById('login-password')?.value || '';

  try {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: identifier, password })
    });
    const data = await res.json();

    if (data.success && data.data) {
      localStorage.setItem('tlb_user', JSON.stringify(data.data));
      updateAuthUI();
      closeAuthModal();
      event.target.reset();
      await loadCart();
      alert(`Chào mừng ${data.data.fullName} quay trở lại!`);
    } else {
      alert(data.message || 'Đăng nhập không thành công.');
    }
  } catch (err) {
    alert('Lỗi kết nối máy chủ khi đăng nhập: ' + err.message);
  }
}

async function submitRegister(event) {
  event.preventDefault();
  const fullName = (document.getElementById('reg-name')?.value || '').trim();
  const email = (document.getElementById('reg-email')?.value || '').trim();
  const phone = (document.getElementById('reg-phone')?.value || '').trim();
  const password = document.getElementById('reg-password')?.value || '';

  try {
    const res = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fullName, email, phone, password })
    });
    const data = await res.json();

    if (data.success && data.data) {
      localStorage.setItem('tlb_user', JSON.stringify(data.data));
      updateAuthUI();
      closeAuthModal();
      event.target.reset();
      await loadCart();
      alert('Đăng ký thành công! Bạn đã được tự động đăng nhập.');
    } else {
      alert(data.message || 'Đăng ký không thành công.');
    }
  } catch (err) {
    alert('Lỗi kết nối máy chủ khi đăng ký: ' + err.message);
  }
}

/* ================= NGĂN KÉO DANH MỤC & LỌC GIÁ ================= */
function toggleCategoryMenu() {
  document.getElementById('category-drawer')?.classList.toggle('hidden');
  document.getElementById('category-backdrop')?.classList.toggle('hidden');
}

function updateDrawerPriceLabel(val) {
  MAX_PRICE_FILTER = Number(val) || 10000000;
  const label = document.getElementById('drawer-price-val');
  if (label) label.textContent = formatVND(MAX_PRICE_FILTER);
}

function applyPriceFilter() {
  toggleCategoryMenu();
  const params = new URLSearchParams(window.location.search);
  const q = document.getElementById('search-input')?.value.trim() || params.get('q') || '';
  const filtered = filterProducts(ALL_PRODUCTS, q, MAX_PRICE_FILTER);
  renderProducts(filtered);

  const summaryEl = document.getElementById('product-summary');
  if (summaryEl) {
    summaryEl.textContent = `Hiển thị ${filtered.length} sản phẩm (dưới ${formatVND(MAX_PRICE_FILTER)})`;
  }
}

/* ================= TÌM KIẾM & LỌC SẢN PHẨM ================= */
function goToSearchPage(event) {
  if (event) event.preventDefault();
  const input = document.getElementById('search-input');
  const q = input ? input.value.trim() : '';

  if (window.location.pathname.includes('search.html')) {
    const newUrl = q ? `search.html?q=${encodeURIComponent(q)}` : 'search.html';
    window.history.pushState({}, '', newUrl);
    runSearchPageFilter();
  } else {
    window.location.href = q ? `search.html?q=${encodeURIComponent(q)}` : 'search.html';
  }
}

function filterProducts(products, keyword, maxPrice = 10000000) {
  const q = (keyword || '').toLowerCase().trim();
  return products.filter(p => {
    const name = (p.name || '').toLowerCase();
    const brandName = (p.brandId?.name || p.brand || '').toLowerCase();
    const catName = (p.categoryId?.name || '').toLowerCase();
    const desc = (p.description || '').toLowerCase();
    const skus = (p.variants || []).map(v => (v.sku || '').toLowerCase()).join(' ');

    const variant = p.variants?.[0] || {};
    const price = Number(variant.salePrice ?? variant.price ?? 0);

    const matchKeyword = !q
      || name.includes(q)
      || brandName.includes(q)
      || catName.includes(q)
      || desc.includes(q)
      || skus.includes(q);

    return matchKeyword && price <= maxPrice;
  });
}

/* ================= TẢI & HIỂN THỊ SẢN PHẨM ================= */
async function loadProducts() {
  const container = document.getElementById('product-list');
  if (container) {
    container.innerHTML = '<p style="grid-column:1/-1; text-align:center; padding:30px; color:#64748b;">⏳ Đang tải danh sách sản phẩm từ máy chủ...</p>';
  }

  try {
    const res = await fetch(`${API_BASE}/products`);
    const result = await res.json();
    ALL_PRODUCTS = Array.isArray(result) ? result : (result.data || []);

    const isSearchPage = window.location.pathname.includes('search.html');
    if (isSearchPage) {
      initSearchPage();
    } else {
      renderProducts(ALL_PRODUCTS);
      const summaryEl = document.getElementById('product-summary');
      if (summaryEl) summaryEl.textContent = `Hiển thị ${ALL_PRODUCTS.length} sản phẩm chính hãng`;
    }
  } catch (err) {
    if (container) {
      container.innerHTML = `<p style="grid-column:1/-1; color:red; text-align:center;">Lỗi tải sản phẩm: ${err.message}</p>`;
    }
  }
}

function initSearchPage() {
  const params = new URLSearchParams(window.location.search);
  const initialQuery = params.get('q') || '';
  const searchInput = document.getElementById('search-input');
  if (searchInput) searchInput.value = initialQuery;

  // Đánh dấu mục đang chọn trên thanh menu
  document.querySelectorAll('.nav-list .nav-item').forEach(link => {
    const href = link.getAttribute('href') || '';
    link.classList.toggle('active', initialQuery && href.includes(`q=${initialQuery}`));
  });

  runSearchPageFilter();
}

function runSearchPageFilter() {
  const params = new URLSearchParams(window.location.search);
  const searchInput = document.getElementById('search-input');
  const q = searchInput ? searchInput.value.trim() : (params.get('q') || '').trim();

  const results = filterProducts(ALL_PRODUCTS, q, MAX_PRICE_FILTER);

  const headingEl = document.getElementById('search-heading');
  const summaryEl = document.getElementById('product-summary');
  if (headingEl) {
    headingEl.textContent = q ? `KẾT QUẢ TÌM KIẾM: "${q.toUpperCase()}"` : 'TẤT CẢ SẢN PHẨM';
  }
  if (summaryEl) {
    summaryEl.textContent = `Tìm thấy ${results.length} sản phẩm phù hợp`;
  }

  renderProducts(results);
}

function renderProducts(products) {
  const grid = document.getElementById('product-list');
  if (!grid) return;

  if (!products.length) {
    grid.innerHTML = `
      <div style="grid-column: 1 / -1; text-align:center; padding:40px 20px; background:#fff; border-radius:12px; border:1px solid var(--border);">
        <p style="font-size:16px; color:var(--text-muted); margin-bottom:14px;">Không tìm thấy sản phẩm nào khớp với tiêu chí của bạn.</p>
        <a href="index.html" class="hero-cta">Xem toàn bộ sản phẩm</a>
      </div>
    `;
    return;
  }

  grid.innerHTML = products.map(product => {
    const variant = product.variants?.[0] || {};
    const basePrice = Number(variant.price ?? 0);
    const salePrice = Number(variant.salePrice ?? basePrice);
    const hasDiscount = basePrice > salePrice;
    const discountPct = hasDiscount ? Math.round((1 - salePrice / basePrice) * 100) : 0;
    const brandName = product.brandId?.name || product.brand || 'YONEX';
    const fallbackImg = `https://placehold.co/400x400/f8fafc/0f172a?text=${encodeURIComponent(brandName)}`;
    const imgUrl = product.images?.[0] || fallbackImg;
    const detailUrl = `product.html?slug=${encodeURIComponent(product.slug || product._id)}`;

    return `
      <article class="product-card">
        ${hasDiscount ? `<span class="badge-discount">-${discountPct}%</span>` : ''}
        <a href="${detailUrl}" style="text-decoration:none; color:inherit;">
          <img src="${imgUrl}" alt="${product.name}" class="product-img"
            onerror="this.onerror=null; this.src='${fallbackImg}';" />
          <div class="product-body" style="padding-bottom:0;">
            <span class="product-brand">${brandName}</span>
            <h4 class="product-title">${product.name}</h4>
          </div>
        </a>
        <div class="product-body" style="padding-top:4px;">
          <div class="product-price-row">
            <span class="price-sale">${formatVND(salePrice)}</span>
            ${hasDiscount ? `<span class="price-old">${formatVND(basePrice)}</span>` : ''}
          </div>
          <div class="stock-info">
            Phiên bản: <strong>${variant.sku || 'Standard'}</strong> • Kho: <strong>${variant.stock ?? 0}</strong>
          </div>
          <button class="add-cart-btn" ${(variant.stock ?? 0) <= 0 ? 'disabled' : ''}
            onclick="addToCart('${product._id}', '${variant.sku}')">
            ${(variant.stock ?? 0) > 0 ? '+ Thêm vào giỏ' : 'Hết hàng'}
          </button>
        </div>
      </article>
    `;
  }).join('');
}

/* ================= GIỎ HÀNG (SỬA THEO SKU KHỚP BACKEND) ================= */
function openUserCart() {
  toggleCart();
}

function toggleCart() {
  document.getElementById('cart-drawer')?.classList.toggle('hidden');
}

async function loadCart() {
  const user = getCurrentUser();
  const container = document.getElementById('cart-items');
  const countBadge = document.getElementById('cart-count');
  const totalEl = document.getElementById('cart-total');

  if (!user) {
    if (countBadge) countBadge.textContent = '0';
    if (totalEl) totalEl.textContent = '0 ₫';
    if (container) {
      container.innerHTML = `
        <p style="color:#64748b; text-align:center; margin-top:40px;">
          Vui lòng <strong>Đăng nhập</strong> để xem và lưu giỏ hàng của bạn.
        </p>
      `;
    }
    return;
  }

  try {
    const res = await fetch(`${API_BASE}/carts/${user._id}`);
    const result = await res.json();
    const items = result.data?.items || [];

    let totalQty = 0;
    let totalMoney = 0;

    if (container) {
      if (!items.length) {
        container.innerHTML = `<p style="color:#64748b; text-align:center; margin-top:40px;">Giỏ hàng của bạn đang trống.</p>`;
      } else {
        container.innerHTML = items.map(item => {
          const product = item.productId || {};
          const variant = product.variants?.find(v => v.sku === item.sku) || {};
          const price = Number(variant.salePrice ?? variant.price ?? 0);

          totalQty += item.quantity;
          totalMoney += price * item.quantity;

          return `
            <div class="cart-item">
              <div>
                <strong>${product.name || 'Sản phẩm'}</strong><br/>
                <small>SKU: ${item.sku} | ${formatVND(price)}</small>
              </div>
              <div style="display:flex; align-items:center; gap:6px;">
                <button onclick="changeQty('${item.sku}', ${item.quantity - 1})" style="width:26px;height:26px;cursor:pointer;">-</button>
                <span><strong>${item.quantity}</strong></span>
                <button onclick="changeQty('${item.sku}', ${item.quantity + 1})" style="width:26px;height:26px;cursor:pointer;">+</button>
                <button onclick="removeItem('${item.sku}')" style="color:red;border:none;background:none;cursor:pointer;margin-left:4px;">✕</button>
              </div>
            </div>
          `;
        }).join('');
      }
    }

    if (countBadge) countBadge.textContent = totalQty;
    if (totalEl) totalEl.textContent = formatVND(totalMoney);
  } catch (err) {
    console.error('Lỗi tải giỏ hàng:', err);
  }
}

async function addToCart(productId, sku) {
  const user = getCurrentUser();
  if (!user) {
    openAuthModal();
    return;
  }

  try {
    const res = await fetch(`${API_BASE}/carts/add`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: user._id, productId, sku, quantity: 1 })
    });
    const data = await res.json();
    if (data.success) {
      await loadCart();
      document.getElementById('cart-drawer')?.classList.remove('hidden');
    } else {
      alert(data.message || 'Không thể thêm vào giỏ');
    }
  } catch (err) {
    alert('Lỗi kết nối server: ' + err.message);
  }
}

async function changeQty(sku, newQty) {
  const user = getCurrentUser();
  if (!user) return;
  if (newQty <= 0) return removeItem(sku);

  await fetch(`${API_BASE}/carts/${user._id}/items/${encodeURIComponent(sku)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ quantity: newQty })
  });
  await loadCart();
}

async function removeItem(sku) {
  const user = getCurrentUser();
  if (!user) return;

  await fetch(`${API_BASE}/carts/${user._id}/items/${encodeURIComponent(sku)}`, {
    method: 'DELETE'
  });
  await loadCart();
}

function checkoutOrder() {
  const user = getCurrentUser();
  if (!user) {
    openAuthModal();
    return;
  }

  const cartText = document.getElementById('cart-total')?.textContent || '0';
  const subTotal = Number(cartText.replace(/[^\d]/g, '')) || 0;
  if (subTotal <= 0) {
    alert('Giỏ hàng của bạn đang trống!');
    return;
  }

  window.location.href = 'checkout.html';
}

/* ================= KHỞI CHẠY TRANG ================= */
updateAuthUI();
loadProducts();
loadCart();