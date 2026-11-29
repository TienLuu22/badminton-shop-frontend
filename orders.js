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

function initOrdersPage() {
  let user = null;
  try {
    user = JSON.parse(localStorage.getItem('tlb_user'));
  } catch {}

  if (!user) {
    alert('Vui lòng đăng nhập để xem lịch sử đơn hàng!');
    window.location.href = 'index.html';
    return;
  }

  loadUserOrders(user._id);
}

async function loadUserOrders(userId) {
  const container = document.getElementById('orders-list');
  const summary = document.getElementById('orders-summary');

  try {
    const res = await fetch(`${API_BASE}/orders/user/${userId}`);
    const result = await res.json();
    const orders = result.data || result || [];

    summary.textContent = `Tổng cộng ${orders.length} đơn hàng`;

    if (!orders.length) {
      container.innerHTML = `
        <div class="order-card" style="text-align:center; padding:40px 20px;">
          <p style="margin-bottom:16px; color:var(--text-muted);">Bạn chưa có đơn hàng nào tại TLB Badminton.</p>
          <a href="index.html" class="hero-cta">Khám phá sản phẩm ngay</a>
        </div>
      `;
      return;
    }

    container.innerHTML = orders.map(order => {
      const status = order.status || 'pending';
      const statusText = STATUS_LABELS[status] || status.toUpperCase();
      const createdDate = order.createdAt
        ? new Date(order.createdAt).toLocaleString('vi-VN')
        : '';
      const total = Number(order.totalAmount?.$numberDecimal || order.totalAmount || 0);
      const addr = order.shippingAddress || {};
      const fullAddress = [addr.street, addr.ward, addr.district, addr.province].filter(Boolean).join(', ');

      const itemsHtml = (order.items || []).map(item => {
        const prod = item.productId || {};
        const name = item.productName || prod.name || 'Sản phẩm cầu lông';
        const img = prod.images?.[0] || 'https://placehold.co/80x80/f8fafc/0f172a?text=TLB';
        const unitPrice = Number(item.unitPrice?.$numberDecimal || item.unitPrice || item.price?.$numberDecimal || item.price || 0);

        return `
          <div class="order-item-row">
            <div class="order-item-left">
              <img src="${img}" alt="${name}"
                onerror="this.onerror=null; this.src='https://placehold.co/80x80/f8fafc/0f172a?text=TLB';" />
              <div>
                <strong>${name}</strong><br/>
                <small style="color:var(--text-muted);">SKU: ${item.sku} • Số lượng: x${item.quantity}</small>
              </div>
            </div>
            <div style="font-weight:700;">${formatVND(unitPrice * item.quantity)}</div>
          </div>
        `;
      }).join('');

      return `
        <div class="order-card">
          <div class="order-card-header">
            <div>
              <a href="order-detail.html?id=${order._id}" class="order-code" style="text-decoration:none; color:var(--navy);">
                Mã đơn: ${order.orderCode || '#' + String(order._id).slice(-6).toUpperCase()}
              </a>
              <span class="order-date">• Đặt lúc ${createdDate}</span>
            </div>
            <div style="display:flex; align-items:center; gap:10px;">
              <span class="badge-status st-${status}">${statusText}</span>
              <a href="order-detail.html?id=${order._id}" style="font-size:13px; font-weight:700; color:var(--accent); text-decoration:none;">
                Xem chi tiết →
              </a>
            </div>
          </div>

          <div>${itemsHtml}</div>

          <div class="order-card-footer">
            <div style="color:var(--text-muted); max-width:560px;">
              <div><strong>Người nhận:</strong> ${addr.receiverName || ''} (${addr.phone || ''})</div>
              <div><strong>Địa chỉ:</strong> ${fullAddress || 'Không có thông tin'}</div>
              <div><strong>Thanh toán:</strong> ${order.paymentMethod === 'banking' ? 'Chuyển khoản QR' : 'Thanh toán khi nhận hàng (COD)'}</div>
              ${order.note ? `<div><strong>Ghi chú:</strong> ${order.note}</div>` : ''}
            </div>
            <div style="text-align:right;">
              <div style="font-size:12px; color:var(--text-muted);">Tổng thanh toán</div>
              <div class="order-total-val">${formatVND(total)}</div>
            </div>
          </div>
        </div>
      `;
    }).join('');
  } catch (err) {
    container.innerHTML = `<p style="color:red;">Không tải được danh sách đơn hàng: ${err.message}</p>`;
  }
}

initOrdersPage();