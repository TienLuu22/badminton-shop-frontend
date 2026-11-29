const API_BASE = 'https://tlb-badminton.onrender.com/api';
const formatVND = (val) => Number(val || 0).toLocaleString('vi-VN') + ' ₫';

const ADMIN_USER = JSON.parse(localStorage.getItem('tlb_user') || 'null');
const ORDER_ID = new URLSearchParams(window.location.search).get('id');

const STATUS_LABELS = {
  pending: '⏳ Chờ xác nhận',
  confirmed: '✅ Đã xác nhận',
  shipping: '🚚 Đang giao hàng',
  delivered: '🎉 Giao thành công',
  completed: '⭐ Hoàn tất (Khách đã nhận)',
  cancelled: '❌ Đã hủy',
  returned: '↩️ Khách hoàn/trả hàng'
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

async function loadAdminOrderDetail() {
  if (!ADMIN_USER || ADMIN_USER.role !== 'admin') {
    window.location.href = 'index.html';
    return;
  }

  const box = document.getElementById('admin-order-detail-box');
  try {
    const res = await fetch(`${API_BASE}/orders/${ORDER_ID}`);
    const result = await res.json();
    if (!result.success) {
      box.innerHTML = `<p style="color:red;">${result.message}</p>`;
      return;
    }

    const order = result.data;
    const addr = order.shippingAddress || {};
    const isEditable = order.status === 'pending';
    const nextOpts = NEXT_STATUS_OPTIONS[order.status] || [];

    box.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid var(--border); padding-bottom:16px; margin-bottom:20px; flex-wrap:wrap; gap:12px;">
        <div>
          <h1 style="font-size:20px; font-weight:800;">Đơn hàng ${order.orderCode || '#' + order._id.slice(-6).toUpperCase()}</h1>
          <small style="color:#64748b;">Ngày đặt: ${new Date(order.createdAt).toLocaleString('vi-VN')}</small>
        </div>
        <div style="display:flex; align-items:center; gap:10px;">
          <span class="badge-status st-${order.status}">${STATUS_LABELS[order.status] || order.status}</span>
          ${nextOpts.length > 0 ? `
            <select id="detail-status-select" class="auth-input" style="margin:0; width:auto;" onchange="updateStatusFromDetail(this.value)">
              ${nextOpts.map(o => `<option value="${o.value}" ${o.value === order.status ? 'selected' : ''}>${o.label}</option>`).join('')}
            </select>
          ` : `<span style="font-size:12px; font-weight:700; color:#64748b;">🔒 Trạng thái đã khóa</span>`}
        </div>
      </div>

      <div style="display:grid; grid-template-columns: 1fr 1fr; gap:24px; margin-bottom:24px;">
        <!-- Cột trái: Thông tin giao nhận (Khóa tự động khi không còn pending) -->
        <form onsubmit="saveShippingChanges(event)" style="background:#f8fafc; padding:16px; border-radius:10px; border:1px solid var(--border);">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
            <h3 style="font-size:15px; font-weight:800;">📍 Thông tin giao nhận</h3>
            <span style="font-size:11px; font-weight:700; color:${isEditable ? '#15803d' : '#b91c1c'};">
              ${isEditable ? '✏️ Có thể chỉnh sửa' : '🔒 Đã khóa (Qua bước xác nhận)'}
            </span>
          </div>

          <label class="form-label">Tên người nhận</label>
          <input type="text" id="ship-name" class="auth-input" value="${addr.receiverName || ''}" ${isEditable ? '' : 'disabled'} required />

          <label class="form-label">Số điện thoại</label>
          <input type="text" id="ship-phone" class="auth-input" value="${addr.phone || ''}" ${isEditable ? '' : 'disabled'} required />

          <label class="form-label">Địa chỉ chi tiết (Số nhà, đường)</label>
          <input type="text" id="ship-street" class="auth-input" value="${addr.street || ''}" ${isEditable ? '' : 'disabled'} required />

          <div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:8px;">
            <div>
              <label class="form-label">Phường/Xã</label>
              <input type="text" id="ship-ward" class="auth-input" value="${addr.ward || ''}" ${isEditable ? '' : 'disabled'} />
            </div>
            <div>
              <label class="form-label">Quận/Huyện</label>
              <input type="text" id="ship-district" class="auth-input" value="${addr.district || ''}" ${isEditable ? '' : 'disabled'} />
            </div>
            <div>
              <label class="form-label">Tỉnh/TP</label>
              <input type="text" id="ship-province" class="auth-input" value="${addr.province || ''}" ${isEditable ? '' : 'disabled'} />
            </div>
          </div>

          <label class="form-label">Ghi chú đơn hàng</label>
          <textarea id="ship-note" rows="2" class="auth-input" ${isEditable ? '' : 'disabled'}>${order.note || ''}</textarea>

          ${isEditable ? `<button type="submit" class="checkout-btn" style="margin-top:8px;">💾 Lưu thông tin giao nhận</button>` : ''}
        </form>

        <!-- Cột phải: Sản phẩm & Thanh toán -->
        <div>
          <h3 style="font-size:15px; font-weight:800; margin-bottom:12px;">🏸 Sản phẩm trong đơn</h3>
          ${(order.items || []).map(item => `
            <div style="display:flex; justify-content:space-between; padding:10px 0; border-bottom:1px solid var(--border); font-size:13px;">
              <div>
                <strong>${item.productName}</strong><br/>
                <small style="color:#64748b;">SKU: ${item.sku} • SL: ${item.quantity}</small>
              </div>
              <strong>${formatVND(item.price * item.quantity)}</strong>
            </div>
          `).join('')}
          <div style="margin-top:16px; text-align:right; font-size:16px;">
            Tổng thanh toán: <strong style="color:var(--accent); font-size:20px;">${formatVND(order.totalAmount)}</strong>
          </div>
        </div>
      </div>
    `;
  } catch (err) {
    box.innerHTML = `<p style="color:red;">Lỗi tải dữ liệu: ${err.message}</p>`;
  }
}

async function updateStatusFromDetail(newStatus) {
  if (newStatus === 'cancelled' && !confirm('Xác nhận hủy đơn hàng này?')) {
    loadAdminOrderDetail();
    return;
  }
  const res = await fetch(`${API_BASE}/orders/admin/${ORDER_ID}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', 'x-user-id': ADMIN_USER._id },
    body: JSON.stringify({ status: newStatus })
  });
  const data = await res.json();
  alert(data.message);
  loadAdminOrderDetail();
}

async function saveShippingChanges(e) {
  e.preventDefault();
  const payload = {
    receiverName: document.getElementById('ship-name').value.trim(),
    phone: document.getElementById('ship-phone').value.trim(),
    street: document.getElementById('ship-street').value.trim(),
    ward: document.getElementById('ship-ward').value.trim(),
    district: document.getElementById('ship-district').value.trim(),
    province: document.getElementById('ship-province').value.trim(),
    note: document.getElementById('ship-note').value.trim()
  };

  const res = await fetch(`${API_BASE}/orders/admin/${ORDER_ID}/shipping`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', 'x-user-id': ADMIN_USER._id },
    body: JSON.stringify(payload)
  });
  const data = await res.json();
  alert(data.message);
  loadAdminOrderDetail();
}

loadAdminOrderDetail();