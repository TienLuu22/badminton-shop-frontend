const API_BASE = 'https://tlb-badminton.onrender.com/api';
const formatVND = (val) => Number(val || 0).toLocaleString('vi-VN') + ' ₫';

const STATUS_LABELS = {
  pending: '⏳ Chờ xác nhận',
  confirmed: '✅ Đã xác nhận',
  shipping: '🚚 Đang giao hàng',
  delivered: '🎉 Giao thành công',
  completed: '⭐ Đã nhận hàng',
  cancelled: '❌ Đã hủy',
  returned: '↩️ Hoàn / Trả hàng'
};

const PAY_STATUS_LABELS = {
  unpaid: 'Chưa thanh toán (Thu hộ COD)',
  pending: 'Chờ đối soát chuyển khoản',
  paid: 'Đã thanh toán',
  refunded: 'Đã hoàn tiền'
};

let CURRENT_ORDER = null;

async function initOrderDetail() {
  const user = JSON.parse(localStorage.getItem('tlb_user') || 'null');
  if (!user) {
    alert('Vui lòng đăng nhập để xem chi tiết đơn hàng!');
    window.location.href = 'index.html';
    return;
  }

  const params = new URLSearchParams(window.location.search);
  const orderId = params.get('id');
  const root = document.getElementById('order-detail-root');

  if (!orderId) {
    root.innerHTML = `<p>Thiếu mã đơn hàng. <a href="orders.html">Quay lại danh sách đơn</a></p>`;
    return;
  }

  try {
    const res = await fetch(`${API_BASE}/orders/${encodeURIComponent(orderId)}`);
    const result = await res.json();

    if (!result.success || !result.data) {
      root.innerHTML = `<p style="color:red;">${result.message || 'Không tìm thấy đơn hàng.'}</p>`;
      return;
    }

    CURRENT_ORDER = result.data;
    renderOrderDetail(CURRENT_ORDER);
  } catch (err) {
    root.innerHTML = `<p style="color:red;">Lỗi tải chi tiết đơn hàng: ${err.message}</p>`;
  }
}

function renderOrderDetail(order) {
  const root = document.getElementById('order-detail-root');
  const status = order.status || 'pending';
  const createdDate = order.createdAt ? new Date(order.createdAt).toLocaleString('vi-VN') : '';
  const addr = order.shippingAddress || {};
  const fullAddress = [addr.street, addr.ward, addr.district, addr.province].filter(Boolean).join(', ');

  const shippingFee = Number(order.shippingFee || 0);
  const totalAmount = Number(order.totalAmount || 0);
  const subtotal = Math.max(0, totalAmount - shippingFee);

  // Thanh tiến trình chuẩn 5 bước
  const steps = [
    { key: 'pending', label: '1. Đặt hàng & Chờ duyệt' },
    { key: 'confirmed', label: '2. Đã xác nhận & Đóng gói' },
    { key: 'shipping', label: '3. Đang giao vận' },
    { key: 'delivered', label: '4. Giao thành công' },
    { key: 'completed', label: '5. Hoàn tất nhận hàng' }
  ];
  const currentIdx = steps.findIndex(s => s.key === status);

  let timelineHtml = '';
  if (status === 'cancelled') {
    timelineHtml = `
      <div style="background:#fee2e2; color:#b91c1c; padding:14px 18px; border-radius:10px; font-weight:700; margin:16px 0;">
        ❌ Đơn hàng này đã bị hủy. Số lượng sản phẩm đã được hoàn lại kho.
      </div>`;
  } else if (status === 'returned') {
    timelineHtml = `
      <div style="background:#ffedd5; color:#c2410c; padding:14px 18px; border-radius:10px; font-weight:700; margin:16px 0;">
        ↩️ Đơn hàng đã được ghi nhận yêu cầu Hoàn / Trả hàng. Sản phẩm đã được hoàn lại kho.
      </div>`;
  } else {
    timelineHtml = `
      <div class="od-timeline">
        ${steps.map((s, idx) => {
          const cls = idx < currentIdx ? 'done' : (idx === currentIdx ? 'current' : '');
          return `<div class="od-step ${cls}">${s.label}</div>`;
        }).join('')}
      </div>`;
  }

  const itemsHtml = (order.items || []).map(item => {
    const prod = item.productId || {};
    const imgUrl = prod.images?.[0] || 'https://placehold.co/90x90/f8fafc/0f172a?text=TLB';
    const unitPrice = Number(item.price || 0);
    const detailLink = prod.slug ? `product.html?slug=${encodeURIComponent(prod.slug)}` : '#';

    return `
      <div class="order-item-row" style="padding:12px 0; border-bottom:1px solid var(--border);">
        <div class="order-item-left">
          <img src="${imgUrl}" alt="${item.productName}"
            onerror="this.onerror=null; this.src='https://placehold.co/90x90/f8fafc/0f172a?text=TLB';" />
          <div>
            <a href="${detailLink}" style="font-weight:700; color:var(--navy); text-decoration:none;">
              ${item.productName}
            </a><br/>
            <small style="color:var(--text-muted);">
              Phân loại (SKU): <strong>${item.sku}</strong> • Đơn giá: ${formatVND(unitPrice)}
            </small><br/>
            <small>Số lượng: <strong>x${item.quantity}</strong></small>
          </div>
        </div>
        <div style="font-weight:800; color:var(--navy);">${formatVND(unitPrice * item.quantity)}</div>
      </div>
    `;
  }).join('');

  root.innerHTML = `
    <div class="order-card">
      <div class="order-card-header">
        <div>
          <span class="order-code" style="font-size:18px;">
            CHI TIẾT ĐƠN HÀNG: ${order.orderCode || '#' + String(order._id).slice(-6).toUpperCase()}
          </span>
          <div style="font-size:13px; color:var(--text-muted); margin-top:4px;">Ngày đặt hàng: ${createdDate}</div>
        </div>
        <span class="badge-status st-${status}">${STATUS_LABELS[status] || status}</span>
      </div>

      ${timelineHtml}

      <h3 style="font-size:15px; font-weight:800; margin-bottom:8px;">🛍️ DANH SÁCH SẢN PHẨM ĐÃ ĐẶT</h3>
      <div>${itemsHtml}</div>

      <div class="od-grid">
        <div style="background:#f8fafc; padding:16px; border-radius:10px; border:1px solid var(--border); font-size:14px;">
          <h4 style="font-size:14px; font-weight:800; margin-bottom:10px; color:var(--navy);">📍 THÔNG TIN NHẬN HÀNG</h4>
          <p style="margin-bottom:6px;"><strong>Người nhận:</strong> ${addr.receiverName || 'N/A'}</p>
          <p style="margin-bottom:6px;"><strong>Số điện thoại:</strong> ${addr.phone || 'N/A'}</p>
          <p style="margin-bottom:6px;"><strong>Địa chỉ:</strong> ${fullAddress || 'N/A'}</p>
          <p style="margin-bottom:6px;"><strong>Phương thức thanh toán:</strong> ${order.paymentMethod === 'banking' ? 'Chuyển khoản QR (Banking)' : 'Thanh toán khi nhận hàng (COD)'}</p>
          <p style="margin-bottom:6px;"><strong>Trạng thái thanh toán:</strong> ${PAY_STATUS_LABELS[order.paymentStatus] || order.paymentStatus}</p>
          ${order.note ? `<p style="margin-top:8px; color:var(--accent);"><strong>Ghi chú:</strong> ${order.note}</p>` : ''}
        </div>

        <div class="summary-box" style="margin-top:0; display:flex; flex-direction:column; justify-content:space-between;">
          <div>
            <h4 style="font-size:14px; font-weight:800; margin-bottom:12px; color:var(--navy);">💰 TỔNG KẾT THANH TOÁN</h4>
            <div class="summary-line">
              <span>Tạm tính tiền hàng:</span>
              <strong>${formatVND(subtotal)}</strong>
            </div>
            <div class="summary-line">
              <span>Phí vận chuyển:</span>
              <strong>${formatVND(shippingFee)}</strong>
            </div>
            <div class="summary-total">
              <span>Tổng cộng:</span>
              <span>${formatVND(totalAmount)}</span>
            </div>
          </div>

          ${status === 'pending' ? `
            <button type="button" onclick="handleCancelOrder('${order._id}')"
              style="margin-top:16px; width:100%; padding:11px; border:1.5px solid #dc2626; background:#fff; color:#dc2626; border-radius:8px; font-weight:700; cursor:pointer;">
              ❌ Hủy đơn hàng này
            </button>
          ` : ''}

          ${status === 'delivered' ? `
            <div style="margin-top:16px; display:flex; flex-direction:column; gap:10px;">
              <button type="button" onclick="handleCustomerOrderAction('${order._id}', 'confirm')"
                style="width:100%; padding:11px; border:none; background:#15803d; color:#fff; border-radius:8px; font-weight:700; cursor:pointer;">
                ✅ Xác nhận đã nhận hàng
              </button>
              <button type="button" onclick="handleCustomerOrderAction('${order._id}', 'return')"
                style="width:100%; padding:11px; border:1.5px solid #b45309; background:#fff; color:#b45309; border-radius:8px; font-weight:700; cursor:pointer;">
                ↩️ Yêu cầu Hoàn / Trả hàng
              </button>
            </div>
          ` : ''}
        </div>
      </div>
    </div>
  `;
}

async function handleCancelOrder(orderId) {
  if (!confirm('Bạn có chắc chắn muốn hủy đơn hàng này không?')) return;

  try {
    const res = await fetch(`${API_BASE}/orders/${encodeURIComponent(orderId)}/cancel`, {
      method: 'PATCH'
    });
    const data = await res.json();
    if (data.success) {
      alert(data.message || 'Đã hủy đơn hàng thành công!');
      CURRENT_ORDER = data.data;
      renderOrderDetail(CURRENT_ORDER);
    } else {
      alert(data.message || 'Không thể hủy đơn hàng.');
    }
  } catch (err) {
    alert('Lỗi kết nối máy chủ: ' + err.message);
  }
}

async function handleCustomerOrderAction(orderId, action) {
  let reason = '';
  if (action === 'return') {
    reason = prompt('Vui lòng nhập lý do hoàn/trả hàng (VD: Sai kích cỡ giày, lỗi sản phẩm...):');
    if (reason === null) return;
  } else if (!confirm('Xác nhận bạn đã nhận đầy đủ hàng hóa và hài lòng với đơn hàng?')) {
    return;
  }

  try {
    const res = await fetch(`${API_BASE}/orders/${encodeURIComponent(orderId)}/customer-action`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, reason })
    });
    const data = await res.json();
    if (data.success) {
      alert(data.message);
      CURRENT_ORDER = data.data;
      renderOrderDetail(CURRENT_ORDER);
    } else {
      alert(data.message || 'Không thể thực hiện thao tác.');
    }
  } catch (err) {
    alert('Lỗi kết nối máy chủ: ' + err.message);
  }
}

initOrderDetail();