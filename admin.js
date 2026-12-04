const API_BASE = 'https://tlb-badminton.onrender.com/api';
const CLOUDINARY_CLOUD_NAME = 'dxf6ydzt';
const CLOUDINARY_UPLOAD_PRESET = 'tlb_badminton_unsigned';

const formatVND = (val) => Number(val || 0).toLocaleString('vi-VN') + ' ₫';

let ADMIN_USER = null;
let ALL_ORDERS = [];
let ALL_PRODUCTS = [];
let selectedProductFiles = [];

const STATUS_LABELS = {
  pending: '⏳ Chờ xác nhận',
  confirmed: '✅ Đã xác nhận',
  shipping: '🚚 Đang giao hàng',
  delivered: '🎉 Giao thành công',
  completed: '⭐ Hoàn tất (Khách đã nhận)',
  cancelled: '❌ Đã hủy',
  returned: '↩️ Khách hoàn / trả hàng'
};

const NEXT_STATUS_OPTIONS = {
  pending: [
    { value: 'pending', label: '⏳ Chờ xác nhận (Hiện tại)' },
    { value: 'confirmed', label: '✅ Xác nhận đơn hàng' },
    { value: 'cancelled', label: '❌ Hủy đơn (Hoàn kho)' }
  ],
  confirmed: [
    { value: 'confirmed', label: '✅ Đã xác nhận (Hiện tại)' },
    { value: 'shipping', label: '🚚 Bàn giao đơn vị vận chuyển' }
  ],
  shipping: [
    { value: 'shipping', label: '🚚 Đang giao hàng (Hiện tại)' },
    { value: 'delivered', label: '🎉 Xác nhận đã giao thành công' }
  ],
  delivered: [],
  completed: [],
  cancelled: [],
  returned: []
};

/* ============== HỘP THOẠI THÔNG BÁO & XÁC NHẬN TRUNG TÂM ============== */
function showToast(message, type = 'success', title = '') {
  return new Promise((resolve) => {
    const modal = document.getElementById('admin-dialog-modal');
    if (!modal) {
      alert(message);
      return resolve(true);
    }

    const iconWrap = document.getElementById('dialog-icon-wrap');
    const titleEl = document.getElementById('dialog-title');
    const msgEl = document.getElementById('dialog-msg');
    const okBtn = document.getElementById('dialog-ok-btn');
    const cancelBtn = document.getElementById('dialog-cancel-btn');

    const themes = {
      success: { icon: '🎉', bg: '#ecfdf5', color: '#16a34a', defaultTitle: 'THÀNH CÔNG' },
      error:   { icon: '❌', bg: '#fef2f2', color: '#dc2626', defaultTitle: 'CÓ LỖI XẢY RA' },
      warning: { icon: '⚠️', bg: '#fffbeb', color: '#d97706', defaultTitle: 'LƯU Ý' }
    };
    const t = themes[type] || themes.success;

    iconWrap.textContent = t.icon;
    iconWrap.style.background = t.bg;
    iconWrap.style.color = t.color;
    titleEl.textContent = title || t.defaultTitle;
    msgEl.textContent = message.replace(/^[🎉✅❌⚠️]\s*/, '');

    cancelBtn.classList.add('hidden');
    okBtn.textContent = 'OK';
    modal.classList.remove('hidden');
    okBtn.focus();

    okBtn.onclick = () => {
      modal.classList.add('hidden');
      okBtn.onclick = null;
      resolve(true);
    };
  });
}

function showConfirmDialog(message, title = 'XÁC NHẬN THAO TÁC') {
  return new Promise((resolve) => {
    const modal = document.getElementById('admin-dialog-modal');
    if (!modal) {
      return resolve(confirm(message));
    }

    const iconWrap = document.getElementById('dialog-icon-wrap');
    const titleEl = document.getElementById('dialog-title');
    const msgEl = document.getElementById('dialog-msg');
    const okBtn = document.getElementById('dialog-ok-btn');
    const cancelBtn = document.getElementById('dialog-cancel-btn');

    iconWrap.textContent = '❓';
    iconWrap.style.background = '#eff6ff';
    iconWrap.style.color = '#2563eb';
    titleEl.textContent = title;
    msgEl.textContent = message;

    cancelBtn.classList.remove('hidden');
    okBtn.textContent = 'Đồng ý';
    modal.classList.remove('hidden');
    okBtn.focus();

    const cleanup = (result) => {
      modal.classList.add('hidden');
      okBtn.onclick = null;
      cancelBtn.onclick = null;
      resolve(result);
    };

    okBtn.onclick = () => cleanup(true);
    cancelBtn.onclick = () => cleanup(false);
  });
}

function initAdminPage() {
  try {
    ADMIN_USER = JSON.parse(localStorage.getItem('tlb_user'));
  } catch {}

  if (!ADMIN_USER || ADMIN_USER.role !== 'admin') {
    alert('Khu vực chỉ dành cho Quản trị viên (Admin)! Vui lòng đăng nhập bằng tài khoản Admin.');
    window.location.href = 'index.html';
    return;
  }

  const adminDisplayName = ADMIN_USER.fullName || ADMIN_USER.name || ADMIN_USER.email || 'Quản trị viên';
  document.getElementById('admin-welcome').textContent = `Xin chào, ${adminDisplayName}`;
  addVariantRow();
  loadMetaOptions();
  loadAdminOrders();
  loadAdminProducts();
}

function switchAdminTab(tabName) {
  ['orders', 'products', 'add'].forEach(t => {
    document.getElementById(`panel-${t}`)?.classList.toggle('hidden', t !== tabName);
    document.getElementById(`tab-btn-${t}`)?.classList.toggle('active', t === tabName);
  });
}

/* ============== TẢI & TẠO NHANH DANH MỤC / THƯƠNG HIỆU CHUẨN ============== */
async function loadMetaOptions() {
  try {
    const res = await fetch(`${API_BASE}/products/meta/options`);
    const result = await res.json();
    if (!result.success) return;

    const { brands = [], categories = [] } = result.data;
    const brandSelect = document.getElementById('prod-brand');
    const catSelect = document.getElementById('prod-category');

    if (brandSelect) {
      brandSelect.innerHTML = '<option value="">-- Chọn thương hiệu --</option>' +
        brands.map(b => `<option value="${b._id}">${b.name}${b.country ? ` (${b.country})` : ''}</option>`).join('');
    }
    if (catSelect) {
      catSelect.innerHTML = '<option value="">-- Chọn danh mục chuẩn --</option>' +
        categories.map(c => `<option value="${c._id}">${c.name}</option>`).join('');
    }
  } catch (err) {
    console.error('Lỗi tải danh mục/thương hiệu:', err);
  }
}

function toggleInlineCreator(type, forceState) {
  const box = document.getElementById(`inline-${type}-box`);
  if (!box) return;
  const shouldShow = typeof forceState === 'boolean' ? forceState : box.classList.contains('hidden');
  box.classList.toggle('hidden', !shouldShow);

  if (shouldShow) {
    const firstInput = box.querySelector('input');
    if (firstInput) {
      firstInput.value = '';
      firstInput.focus();
    }
    if (type === 'brand') {
      document.getElementById('inline-brand-country').value = '';
    }
  }
}

async function saveInlineBrand() {
  const nameInput = document.getElementById('inline-brand-name');
  const countryInput = document.getElementById('inline-brand-country');
  const name = nameInput.value.trim();
  const country = countryInput.value.trim();

  if (!name || !country) {
    showToast('Vui lòng nhập đầy đủ Tên thương hiệu và Quốc gia xuất xứ!', 'warning');
    return;
  }

  const btn = document.getElementById('btn-save-inline-brand');
  btn.disabled = true;
  btn.textContent = '⏳ Đang lưu...';

  try {
    const res = await fetch(`${API_BASE}/products/brands`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': ADMIN_USER._id
      },
      body: JSON.stringify({ name, country })
    });
    const data = await res.json();

    if (data.success) {
      await loadMetaOptions();
      document.getElementById('prod-brand').value = data.data._id;
      toggleInlineCreator('brand', false);
      showToast(`Đã lưu thương hiệu "${data.data.name}"!`);
    } else {
      showToast(data.message || 'Không thể lưu thương hiệu', 'error');
    }
  } catch (err) {
    showToast('Lỗi kết nối: ' + err.message, 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = '💾 Lưu hãng';
  }
}

async function saveInlineCategory() {
  const nameInput = document.getElementById('inline-category-name');
  const name = nameInput.value.trim();

  if (!name) {
    showToast('Vui lòng nhập Tên danh mục!', 'warning');
    return;
  }

  const btn = document.getElementById('btn-save-inline-category');
  btn.disabled = true;
  btn.textContent = '⏳ Đang lưu...';

  try {
    const res = await fetch(`${API_BASE}/products/categories`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': ADMIN_USER._id
      },
      body: JSON.stringify({ name })
    });
    const data = await res.json();

    if (data.success) {
      await loadMetaOptions();
      document.getElementById('prod-category').value = data.data._id;
      toggleInlineCreator('category', false);
      showToast(`Đã lưu danh mục "${data.data.name}"!`);
    } else {
      showToast(data.message || 'Không thể lưu danh mục', 'error');
    }
  } catch (err) {
    showToast('Lỗi kết nối: ' + err.message, 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = '💾 Lưu danh mục';
  }
}

/* ============== XỬ LÝ CHỌN & UPLOAD ẢNH CLOUDINARY ============== */
function handleProductFilesSelect(event) {
  const files = Array.from(event.target.files);
  const allowedTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];

  files.forEach(file => {
    if (!allowedTypes.includes(file.type)) {
      showToast(`File "${file.name}" không hợp lệ (chỉ nhận PNG, JPG, JPEG, WEBP).`, 'warning');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast(`File "${file.name}" vượt quá dung lượng 5MB.`, 'warning');
      return;
    }
    selectedProductFiles.push(file);
  });

  event.target.value = '';
  renderImagePreviews();
}

function removeSelectedImage(index) {
  selectedProductFiles.splice(index, 1);
  renderImagePreviews();
}

function renderImagePreviews() {
  const box = document.getElementById('image-preview-box');
  if (!box) return;
  box.innerHTML = '';

  selectedProductFiles.forEach((file, idx) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const wrap = document.createElement('div');
      wrap.style.cssText = 'position:relative; width:84px; height:84px; border:1px solid #cbd5e1; border-radius:8px; background:#fff; padding:4px;';
      wrap.innerHTML = `
        <img src="${e.target.result}" style="width:100%; height:100%; object-fit:contain; border-radius:4px;" />
        <button type="button" onclick="removeSelectedImage(${idx})"
          style="position:absolute; top:-6px; right:-6px; width:20px; height:20px; border-radius:50%; border:none; background:#e11d48; color:#fff; font-size:12px; cursor:pointer; line-height:1;">
          ×
        </button>
        ${idx === 0 ? '<span style="position:absolute; bottom:2px; left:4px; right:4px; background:rgba(15,23,42,0.75); color:#fff; font-size:9px; text-align:center; border-radius:3px;">Ảnh chính</span>' : ''}
      `;
      box.appendChild(wrap);
    };
    reader.readAsDataURL(file);
  });
}

async function uploadToCloudinary(file) {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);

  const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`, {
    method: 'POST',
    body: formData
  });
  const data = await res.json();
  if (!res.ok || !data.secure_url) {
    throw new Error(data.error?.message || 'Upload ảnh lên Cloudinary thất bại');
  }
  return data.secure_url.replace('/upload/', '/upload/f_auto,q_auto/');
}

/* ================= QUẢN LÝ ĐƠN HÀNG ================= */
async function loadAdminOrders() {
  const tbody = document.getElementById('admin-orders-tbody');
  try {
    const res = await fetch(`${API_BASE}/orders/admin/all`, {
      headers: { 'x-user-id': ADMIN_USER._id }
    });
    const result = await res.json();
    if (!result.success) {
      tbody.innerHTML = `<tr><td colspan="5" style="color:red;">${result.message}</td></tr>`;
      return;
    }

    ALL_ORDERS = result.data || [];
    updateStats();
    renderAdminOrders();
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="5" style="color:red;">Lỗi kết nối: ${err.message}</td></tr>`;
  }
}

function renderAdminOrders() {
  const tbody = document.getElementById('admin-orders-tbody');
  const filterStatus = document.getElementById('admin-order-filter').value;

  const filtered = filterStatus === 'all'
    ? ALL_ORDERS
    : ALL_ORDERS.filter(o => o.status === filterStatus);

  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding:24px; color:#64748b;">Không có đơn hàng nào phù hợp.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered.map(order => {
    const addr = order.shippingAddress || {};
    const fullAddr = [addr.street, addr.ward, addr.district, addr.province].filter(Boolean).join(', ');
    const createdDate = order.createdAt ? new Date(order.createdAt).toLocaleString('vi-VN') : '';
    const itemsList = (order.items || []).map(i =>
      `<div>• <strong>${i.productName}</strong> (${i.sku}) x${i.quantity}</div>`
    ).join('');
    const nextOpts = NEXT_STATUS_OPTIONS[order.status] || [];

    return `
      <tr>
        <td>
          <strong>${order.orderCode || '#' + String(order._id).slice(-6).toUpperCase()}</strong><br/>
          <small style="color:#64748b;">${createdDate}</small><br/>
          <a href="admin-order-detail.html?id=${order._id}" style="font-size:12px; color:var(--accent); font-weight:700;">Quản lý chi tiết →</a>
        </td>
        <td>
          <strong>${addr.receiverName || order.userId?.fullName || 'Khách'}</strong><br/>
          <small>SĐT: ${addr.phone || ''}</small><br/>
          <small style="color:#475569;">${fullAddr}</small>
          ${order.note ? `<div style="color:var(--accent); font-size:12px; margin-top:4px;">Ghi chú: ${order.note}</div>` : ''}
        </td>
        <td>${itemsList}</td>
        <td>
          <strong style="color:var(--accent);">${formatVND(order.totalAmount)}</strong><br/>
          <small>${order.paymentMethod === 'banking' ? 'Chuyển khoản QR' : 'COD'}</small><br/>
          <span class="badge-status st-${order.status}" style="display:inline-block; margin-top:4px;">
            ${STATUS_LABELS[order.status] || order.status}
          </span>
        </td>
        <td>
          ${nextOpts.length > 0 ? `
            <select onchange="changeOrderStatus('${order._id}', this.value)" class="auth-input" style="margin:0; padding:6px 8px; font-size:12px;">
              ${nextOpts.map(opt => `
                <option value="${opt.value}" ${opt.value === order.status ? 'selected' : ''}>
                  ${opt.label}
                </option>
              `).join('')}
            </select>
          ` : `
            <span style="font-size:12px; font-weight:700; color:#64748b;">
              🔒 Đã chốt trạng thái
            </span>
          `}
        </td>
      </tr>
    `;
  }).join('');
}

async function changeOrderStatus(orderId, newStatus) {
  if (newStatus === 'cancelled') {
    const ok = await showConfirmDialog(
      'Hủy đơn hàng này sẽ chốt đơn và tự động cộng trả lại tồn kho. Bạn có chắc muốn tiếp tục?',
      'HỦY ĐƠN HÀNG & HOÀN KHO'
    );
    if (!ok) {
      renderAdminOrders();
      return;
    }
  }

  try {
    const res = await fetch(`${API_BASE}/orders/admin/${orderId}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': ADMIN_USER._id
      },
      body: JSON.stringify({ status: newStatus })
    });
    const data = await res.json();
    if (data.success) {
      showToast('Đã cập nhật trạng thái đơn hàng!');
      await loadAdminOrders();
      await loadAdminProducts();
    } else {
      showToast(data.message || 'Không thể cập nhật trạng thái.', 'error');
      renderAdminOrders();
    }
  } catch (err) {
    showToast('Lỗi kết nối: ' + err.message, 'error');
  }
}

/* ================= QUẢN LÝ SẢN PHẨM & TỒN KHO ================= */
async function loadAdminProducts() {
  const tbody = document.getElementById('admin-products-tbody');
  try {
    const res = await fetch(`${API_BASE}/products`);
    const result = await res.json();
    ALL_PRODUCTS = result.data || [];
    updateStats();

    if (!ALL_PRODUCTS.length) {
      tbody.innerHTML = `<tr><td colspan="4" style="text-align:center;">Chưa có sản phẩm nào.</td></tr>`;
      return;
    }

    tbody.innerHTML = ALL_PRODUCTS.map(p => {
      const img = p.images?.[0] || 'https://placehold.co/60x60?text=TLB';
      const brandName = p.brandId?.name || 'N/A';
      const brandCountry = p.brandId?.country ? ` (${p.brandId.country})` : '';
      const variantsHtml = (p.variants || []).map(v => {
        const hasDiscount = v.salePrice !== null && v.salePrice !== undefined && v.salePrice < v.price;
        const pct = hasDiscount ? Math.round((1 - v.salePrice / v.price) * 100) : 0;
        return `
          <div style="margin-bottom:4px; padding:4px 8px; background:#f8fafc; border-radius:6px; border:1px solid var(--border);">
            <strong>${v.sku}</strong> ${v.attributes?.weight ? `(${v.attributes.weight})` : ''} —
            Giá bán: <strong style="color:var(--accent);">${formatVND(v.salePrice ?? v.price)}</strong>
            ${hasDiscount ? `<small style="color:#16a34a; font-weight:700;">(-${pct}%)</small>` : ''}
            - Tồn kho: <strong>${v.stock}</strong>
          </div>
        `;
      }).join('');

      return `
        <tr>
          <td><img src="${img}" style="width:54px; height:54px; object-fit:contain; border-radius:8px; border:1px solid var(--border);" /></td>
          <td>
            <strong>${p.name}</strong><br/>
            <small style="color:#64748b;">Hãng: ${brandName}${brandCountry} | Slug: ${p.slug}</small>
          </td>
          <td>${variantsHtml}</td>
          <td>
            <button type="button" class="btn-sm" style="background:#0f172a; color:#fff; margin-bottom:6px;" onclick="openSkuModal('${p._id}')">
              ✏️ Sửa / Thêm SKU
            </button><br/>
            <button type="button" class="btn-sm" style="background:#fee2e2; color:#b91c1c;" onclick="deleteProductAdmin('${p._id}', '${p.name.replace(/'/g, "\\'")}')">
              🗑️ Xóa
            </button>
          </td>
        </tr>
      `;
    }).join('');
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="4" style="color:red;">Lỗi tải sản phẩm: ${err.message}</td></tr>`;
  }
}

/* ================= MODAL SỬA & THÊM BIẾN THỂ SKU ================= */
function openSkuModal(productId) {
  const product = ALL_PRODUCTS.find(p => p._id === productId);
  if (!product) return;

  document.getElementById('edit-sku-product-id').value = product._id;
  document.getElementById('sku-modal-title').textContent = `QUẢN LÝ SKU: ${product.name}`;

  const list = document.getElementById('modal-variants-list');
  list.innerHTML = '';

  (product.variants || []).forEach(v => addModalVariantRow(v));
  if (!product.variants?.length) addModalVariantRow();

  document.getElementById('sku-modal').classList.remove('hidden');
}

function closeSkuModal() {
  document.getElementById('sku-modal').classList.add('hidden');
}

function addModalVariantRow(variant = {}) {
  const list = document.getElementById('modal-variants-list');
  const row = document.createElement('div');
  row.className = 'variant-row';
  row.style.marginBottom = '8px';

  const weightVal = variant.attributes?.weight || '';
  let discountPercent = '';
  if (variant.price && variant.salePrice !== null && variant.salePrice !== undefined && variant.salePrice < variant.price) {
    discountPercent = Math.round((1 - variant.salePrice / variant.price) * 100);
  }

  row.innerHTML = `
    <input type="text" class="auth-input m-sku" placeholder="Mã SKU (VD: AX77P-3UG5)" value="${variant.sku || ''}" required style="margin:0;" />
    <input type="text" class="auth-input m-weight" placeholder="Thông số (VD: 3U-G5)" value="${weightVal}" style="margin:0;" />
    <input type="number" class="auth-input m-price" placeholder="Giá gốc (VNĐ)" value="${variant.price || ''}" required style="margin:0;" />
    <input type="number" class="auth-input m-discount" placeholder="% giảm (VD: 5)" value="${discountPercent}" min="0" max="99" step="any" style="margin:0;" />
    <input type="number" class="auth-input m-stock" placeholder="Kho" value="${variant.stock ?? 10}" min="0" required style="margin:0;" />
    <button type="button" onclick="this.parentElement.remove()" title="Xóa SKU này" style="background:none; border:none; color:red; font-weight:800; cursor:pointer;">✕</button>
  `;
  list.appendChild(row);
}

async function saveModalVariants() {
  const productId = document.getElementById('edit-sku-product-id').value;
  const rows = document.querySelectorAll('#modal-variants-list .variant-row');

  if (!rows.length) {
    showToast('Sản phẩm phải có ít nhất 1 biến thể SKU!', 'warning');
    return;
  }

  const updatedVariants = [];
  const seenSkus = new Set();

  for (const row of rows) {
    const sku = row.querySelector('.m-sku').value.trim().toUpperCase();
    const weightVal = row.querySelector('.m-weight').value.trim();
    const price = Number(row.querySelector('.m-price').value);
    const discountRaw = row.querySelector('.m-discount').value.trim();
    const discount = discountRaw !== '' ? Number(discountRaw) : 0;
    const stock = Number(row.querySelector('.m-stock').value);

    if (!sku || isNaN(price) || price <= 0) {
      showToast('Vui lòng nhập đầy đủ Mã SKU và Giá gốc hợp lệ cho tất cả các dòng!', 'warning');
      return;
    }
    if (isNaN(discount) || discount < 0 || discount >= 100) {
      showToast(`Phần trăm giảm giá của SKU "${sku}" phải từ 0 đến 99%!`, 'warning');
      return;
    }
    if (seenSkus.has(sku)) {
      showToast(`Mã SKU "${sku}" bị trùng lặp trong cùng sản phẩm!`, 'warning');
      return;
    }
    seenSkus.add(sku);

    const salePrice = discount > 0 ? Math.round(price * (1 - discount / 100)) : null;

    updatedVariants.push({
      sku,
      attributes: weightVal ? { weight: weightVal } : {},
      price,
      salePrice,
      stock: isNaN(stock) || stock < 0 ? 0 : stock
    });
  }

  const btn = document.getElementById('save-sku-modal-btn');
  btn.disabled = true;
  btn.textContent = '⏳ Đang lưu...';

  try {
    const res = await fetch(`${API_BASE}/products/${productId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': ADMIN_USER._id
      },
      body: JSON.stringify({ variants: updatedVariants })
    });
    const data = await res.json();

    if (data.success) {
      await showToast('Đã cập nhật danh sách SKU & khuyến mãi!');
      closeSkuModal();
      await loadAdminProducts();
    } else {
      showToast(data.message || 'Lỗi khi lưu SKU', 'error');
    }
  } catch (err) {
    showToast('Lỗi kết nối: ' + err.message, 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = '💾 Lưu thay đổi SKU';
  }
}

async function deleteProductAdmin(productId, name) {
  const ok = await showConfirmDialog(
    `Bạn có chắc chắn muốn xóa sản phẩm "${name}" khỏi cửa hàng?`,
    'XÓA SẢN PHẨM'
  );
  if (!ok) return;

  try {
    const res = await fetch(`${API_BASE}/products/${productId}`, {
      method: 'DELETE',
      headers: { 'x-user-id': ADMIN_USER._id }
    });
    const data = await res.json();
    if (data.success) {
      showToast(`Đã xóa sản phẩm "${name}"!`);
      loadAdminProducts();
    } else {
      showToast(data.message || 'Không thể xóa sản phẩm', 'error');
    }
  } catch (err) {
    showToast('Lỗi kết nối: ' + err.message, 'error');
  }
}

/* ================= FORM ĐĂNG SẢN PHẨM MỚI ================= */
function autoGenerateSlug(text) {
  const slug = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
  document.getElementById('prod-slug').value = slug;
}

function addVariantRow() {
  const container = document.getElementById('variants-builder');
  const row = document.createElement('div');
  row.className = 'variant-row';
  row.innerHTML = `
    <input type="text" class="auth-input v-sku" placeholder="Mã SKU (VD: 88DP-4UG5)" required style="margin:0;" />
    <input type="text" class="auth-input v-weight" placeholder="Thông số (VD: 4U-G5)" style="margin:0;" />
    <input type="number" class="auth-input v-price" placeholder="Giá gốc (VNĐ)" required style="margin:0;" />
    <input type="number" class="auth-input v-discount" placeholder="% giảm (VD: 5)" min="0" max="99" step="any" style="margin:0;" />
    <input type="number" class="auth-input v-stock" placeholder="Kho" value="10" min="0" required style="margin:0;" />
    <button type="button" onclick="this.parentElement.remove()" style="background:none; border:none; color:red; font-weight:800; cursor:pointer;">✕</button>
  `;
  container.appendChild(row);
}

async function submitNewProduct(event) {
  event.preventDefault();

  const variantRows = document.querySelectorAll('#variants-builder .variant-row');
  if (!variantRows.length) {
    showToast('Vui lòng thêm ít nhất 1 phân loại SKU!', 'warning');
    return;
  }

  const brandId = document.getElementById('prod-brand').value;
  const categoryId = document.getElementById('prod-category').value;

  if (!brandId || !categoryId) {
    showToast('Vui lòng chọn đầy đủ Thương hiệu và Danh mục chuẩn!', 'warning');
    return;
  }

  if (selectedProductFiles.length === 0) {
    showToast('Vui lòng chọn ít nhất 1 hình ảnh sản phẩm (.png, .jpg, .jpeg, .webp)!', 'warning');
    return;
  }

  const variants = Array.from(variantRows).map(row => {
    const price = Number(row.querySelector('.v-price').value);
    const discountRaw = row.querySelector('.v-discount').value.trim();
    const discount = discountRaw !== '' ? Number(discountRaw) : 0;
    const weightVal = row.querySelector('.v-weight').value.trim();
    const salePrice = discount > 0 && discount < 100 ? Math.round(price * (1 - discount / 100)) : null;

    return {
      sku: row.querySelector('.v-sku').value.trim().toUpperCase(),
      attributes: weightVal ? { weight: weightVal } : {},
      price,
      salePrice,
      stock: Number(row.querySelector('.v-stock').value) || 0
    };
  });

  const submitBtn = event.target.querySelector('button[type="submit"]');
  submitBtn.disabled = true;
  submitBtn.textContent = '⏳ Đang tải ảnh lên Cloudinary & lưu sản phẩm...';

  try {
    const images = await Promise.all(selectedProductFiles.map(file => uploadToCloudinary(file)));

    const payload = {
      name: document.getElementById('prod-name').value.trim(),
      slug: document.getElementById('prod-slug').value.trim(),
      brandId,
      categoryId,
      images,
      description: document.getElementById('prod-desc').value.trim(),
      variants,
      status: 'active'
    };

    const res = await fetch(`${API_BASE}/products`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': ADMIN_USER._id
      },
      body: JSON.stringify(payload)
    });
    const data = await res.json();

    if (data.success) {
      await showToast('Đã đăng sản phẩm mới thành công!');
      event.target.reset();
      toggleInlineCreator('brand', false);
      toggleInlineCreator('category', false);
      selectedProductFiles = [];
      renderImagePreviews();
      document.getElementById('variants-builder').innerHTML = '';
      addVariantRow();
      await loadAdminProducts();
      switchAdminTab('products');
    } else {
      showToast(data.message || 'Lỗi khi đăng sản phẩm: ' + (data.error || ''), 'error');
    }
  } catch (err) {
    showToast('Lỗi: ' + err.message, 'error');
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = '💾 LƯU & ĐĂNG SẢN PHẨM';
  }
}

/* ================= CẬP NHẬT THỐNG KÊ ================= */
function updateStats() {
  const validRevenueOrders = ALL_ORDERS.filter(o => o.status === 'delivered' || o.status === 'completed');
  const revenue = validRevenueOrders.reduce((sum, o) => sum + Number(o.totalAmount || 0), 0);
  const pendingCount = ALL_ORDERS.filter(o => o.status === 'pending').length;

  document.getElementById('stat-revenue').textContent = formatVND(revenue);
  document.getElementById('stat-pending').textContent = pendingCount;
  document.getElementById('stat-orders').textContent = ALL_ORDERS.length;
  document.getElementById('stat-products').textContent = ALL_PRODUCTS.length;
}

initAdminPage();