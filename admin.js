const API_BASE = 'https://tlb-badminton.onrender.com/api';
const formatVND = (val) => Number(val || 0).toLocaleString('vi-VN') + ' ₫';

let ADMIN_USER = null;
let ALL_ORDERS = [];
let ALL_PRODUCTS = [];

const STATUS_LABELS = {
  pending: '⏳ Chờ xác nhận',
  confirmed: '✅ Đã xác nhận',
  shipping: '🚚 Đang giao hàng',
  delivered: '🎉 Giao thành công',
  completed: '⭐ Hoàn tất (Khách đã nhận)',
  cancelled: '❌ Đã hủy',
  returned: '↩️ Khách hoàn / trả hàng'
};

// Quy tắc chuyển trạng thái 1 chiều dành riêng cho Admin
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

/* ================= TẢI DANH MỤC & THƯƠNG HIỆU ================= */
async function loadMetaOptions() {
  try {
    const res = await fetch(`${API_BASE}/products/meta/options`);
    const result = await res.json();
    if (!result.success) return;

    const { brands = [], categories = [] } = result.data;
    const brandSelect = document.getElementById('prod-brand');
    const catSelect = document.getElementById('prod-category');

    brandSelect.innerHTML = brands.map(b => `<option value="${b._id}">${b.name}</option>`).join('');
    catSelect.innerHTML = categories.map(c => `<option value="${c._id}">${c.name}</option>`).join('');
  } catch (err) {
    console.error('Lỗi tải danh mục/thương hiệu:', err);
  }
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
  if (newStatus === 'cancelled' &&
      !confirm('Hủy đơn hàng này sẽ chốt đơn và tự động cộng trả lại tồn kho. Tiếp tục?')) {
    renderAdminOrders();
    return;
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
      await loadAdminOrders();
      await loadAdminProducts();
    } else {
      alert(data.message || 'Không thể cập nhật trạng thái.');
      renderAdminOrders();
    }
  } catch (err) {
    alert('Lỗi kết nối: ' + err.message);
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
      const variantsHtml = (p.variants || []).map(v => `
        <div style="margin-bottom:4px; padding:4px 8px; background:#f8fafc; border-radius:6px; border:1px solid var(--border);">
          <strong>${v.sku}</strong> — Giá bán: <strong style="color:var(--accent);">${formatVND(v.salePrice ?? v.price)}</strong>
          - Tồn kho: <strong>${v.stock}</strong>
        </div>
      `).join('');

      return `
        <tr>
          <td><img src="${img}" style="width:54px; height:54px; object-fit:contain; border-radius:8px; border:1px solid var(--border);" /></td>
          <td>
            <strong>${p.name}</strong><br/>
            <small style="color:#64748b;">Hãng: ${brandName} | Slug: ${p.slug}</small>
          </td>
          <td>${variantsHtml}</td>
          <td>
            <button type="button" class="btn-sm" style="background:#0f172a; color:#fff; margin-bottom:6px;" onclick="quickUpdateStock('${p._id}')">
              ✏️ Sửa tồn kho
            </button><br/>
            <button type="button" class="btn-sm" style="background:#fee2e2; color:#b91c1c;" onclick="deleteProductAdmin('${p._id}', '${p.name}')">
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

async function quickUpdateStock(productId) {
  const product = ALL_PRODUCTS.find(p => p._id === productId);
  if (!product || !product.variants?.length) return;

  const updatedVariants = product.variants.map(v => {
    const newStockStr = prompt(`Nhập số lượng tồn kho mới cho SKU "${v.sku}" (hiện tại: ${v.stock}):`, v.stock);
    if (newStockStr === null) return v;
    const parsed = parseInt(newStockStr, 10);
    return { ...v, stock: isNaN(parsed) || parsed < 0 ? v.stock : parsed };
  });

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
      alert('Đã cập nhật tồn kho!');
      loadAdminProducts();
    } else {
      alert(data.message || 'Lỗi cập nhật tồn kho');
    }
  } catch (err) {
    alert('Lỗi kết nối: ' + err.message);
  }
}

async function deleteProductAdmin(productId, name) {
  if (!confirm(`Bạn có chắc chắn muốn xóa sản phẩm "${name}" khỏi cửa hàng?`)) return;

  try {
    const res = await fetch(`${API_BASE}/products/${productId}`, {
      method: 'DELETE',
      headers: { 'x-user-id': ADMIN_USER._id }
    });
    const data = await res.json();
    if (data.success) {
      alert('Đã xóa sản phẩm!');
      loadAdminProducts();
    } else {
      alert(data.message || 'Không thể xóa sản phẩm');
    }
  } catch (err) {
    alert('Lỗi kết nối: ' + err.message);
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
    <input type="number" class="auth-input v-sale" placeholder="Giá KM (nếu có)" style="margin:0;" />
    <input type="number" class="auth-input v-stock" placeholder="Kho" value="10" min="0" required style="margin:0;" />
    <button type="button" onclick="this.parentElement.remove()" style="background:none; border:none; color:red; font-weight:800; cursor:pointer;">✕</button>
  `;
  container.appendChild(row);
}

async function submitNewProduct(event) {
  event.preventDefault();
  const variantRows = document.querySelectorAll('#variants-builder .variant-row');
  if (!variantRows.length) {
    alert('Vui lòng thêm ít nhất 1 phân loại SKU!');
    return;
  }

  const variants = Array.from(variantRows).map(row => {
    const price = Number(row.querySelector('.v-price').value);
    const saleVal = row.querySelector('.v-sale').value;
    const weightVal = row.querySelector('.v-weight').value.trim();
    return {
      sku: row.querySelector('.v-sku').value.trim().toUpperCase(),
      attributes: weightVal ? { weight: weightVal } : {},
      price,
      salePrice: saleVal ? Number(saleVal) : null,
      stock: Number(row.querySelector('.v-stock').value) || 0
    };
  });

  const images = document.getElementById('prod-images').value
    .split('\n')
    .map(s => s.trim())
    .filter(Boolean);

  const payload = {
    name: document.getElementById('prod-name').value.trim(),
    slug: document.getElementById('prod-slug').value.trim(),
    brandId: document.getElementById('prod-brand').value,
    categoryId: document.getElementById('prod-category').value,
    images,
    description: document.getElementById('prod-desc').value.trim(),
    variants,
    status: 'active'
  };

  try {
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
      alert('🎉 Đã đăng sản phẩm mới thành công!');
      event.target.reset();
      document.getElementById('variants-builder').innerHTML = '';
      addVariantRow();
      await loadAdminProducts();
      switchAdminTab('products');
    } else {
      alert(data.message || 'Lỗi khi đăng sản phẩm: ' + (data.error || ''));
    }
  } catch (err) {
    alert('Lỗi kết nối máy chủ: ' + err.message);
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