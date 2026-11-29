const API_BASE = 'https://tlb-badminton.onrender.com/api';
const formatVND = (val) => Number(val || 0).toLocaleString('vi-VN') + ' ₫';

let CURRENT_USER = null;
let SUB_TOTAL = 0;
const SHIPPING_FEE = 30000;
let SELECTED_PAYMENT = 'cod';

function initCheckoutPage() {
  try {
    CURRENT_USER = JSON.parse(localStorage.getItem('tlb_user'));
  } catch {}

  if (!CURRENT_USER) {
    alert('Vui lòng đăng nhập trước khi tiến hành thanh toán!');
    window.location.href = 'index.html';
    return;
  }

  document.getElementById('co-name').value = CURRENT_USER.fullName || '';
  document.getElementById('co-phone').value = CURRENT_USER.phone || '';

  loadCheckoutItems();
}

async function loadCheckoutItems() {
  const container = document.getElementById('co-items-list');
  try {
    const res = await fetch(`${API_BASE}/carts/${CURRENT_USER._id}`);
    const result = await res.json();
    const items = result.data?.items || [];

    if (!items.length) {
      alert('Giỏ hàng của bạn đang trống, quay lại trang chủ để chọn sản phẩm nhé!');
      window.location.href = 'index.html';
      return;
    }

    SUB_TOTAL = 0;
    container.innerHTML = items.map(item => {
      const product = item.productId || {};
      const variant = product.variants?.find(v => v.sku === item.sku) || {};
      const unitPrice = Number(variant.salePrice?.$numberDecimal || variant.salePrice
        || variant.price?.$numberDecimal || variant.price || 0);
      const lineTotal = unitPrice * item.quantity;
      SUB_TOTAL += lineTotal;
      const imgUrl = product.images?.[0] || 'https://placehold.co/100x100?text=TLB';

      return `
        <div class="co-item">
          <img src="${imgUrl}" alt="${product.name || 'Sản phẩm'}" />
          <div class="co-item-info">
            <h4>${product.name || 'Sản phẩm cầu lông'}</h4>
            <small>Phân loại (SKU): <strong>${item.sku}</strong> • Đơn giá: ${formatVND(unitPrice)}</small><br/>
            <small>Số lượng: <strong>x${item.quantity}</strong></small>
          </div>
          <div class="co-item-price">${formatVND(lineTotal)}</div>
        </div>
      `;
    }).join('');

    const grandTotal = SUB_TOTAL + SHIPPING_FEE;
    document.getElementById('co-subtotal').textContent = formatVND(SUB_TOTAL);
    document.getElementById('co-shipping').textContent = formatVND(SHIPPING_FEE);
    document.getElementById('co-grand-total').textContent = formatVND(grandTotal);

    updateQRCode(grandTotal);
  } catch (err) {
    container.innerHTML = `<p style="color:red;">Lỗi tải danh sách hàng hóa: ${err.message}</p>`;
  }
}

function selectPaymentMethod(method) {
  SELECTED_PAYMENT = method;
  document.getElementById('opt-cod').classList.toggle('active', method === 'cod');
  document.getElementById('opt-qr').classList.toggle('active', method === 'banking');

  document.querySelector('input[value="cod"]').checked = (method === 'cod');
  document.querySelector('input[value="banking"]').checked = (method === 'banking');

  const qrSection = document.getElementById('qr-section');
  qrSection.classList.toggle('hidden', method !== 'banking');
}

function updateQRCode(amount) {
  const bankId = 'MB';
  const accountNo = '0901234567';
  const accountName = encodeURIComponent('TLB BADMINTON SHOP');
  const noteText = `TLB ${String(CURRENT_USER._id).slice(-5).toUpperCase()}`;

  document.getElementById('qr-content').textContent = noteText;
  document.getElementById('qr-img').src =
    `https://img.vietqr.io/image/${bankId}-${accountNo}-compact2.png?amount=${amount}&addInfo=${encodeURIComponent(noteText)}&accountName=${accountName}`;
}

async function confirmOrderFromPage(event) {
  event.preventDefault();
  if (!CURRENT_USER) return;

  const btn = event.target.querySelector('button[type="submit"]');
  const originalText = btn.textContent;
  btn.textContent = 'Đang xử lý đơn hàng...';
  btn.disabled = true;

  try {
    const shippingAddress = {
      receiverName: document.getElementById('co-name').value.trim(),
      phone: document.getElementById('co-phone').value.trim(),
      province: document.getElementById('co-province').value.trim(),
      district: document.getElementById('co-district').value.trim(),
      ward: document.getElementById('co-ward').value.trim(),
      street: document.getElementById('co-street').value.trim()
    };
    const note = document.getElementById('co-note').value.trim();

    const res = await fetch(`${API_BASE}/orders/checkout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: CURRENT_USER._id,
        shippingAddress,
        note,
        paymentMethod: SELECTED_PAYMENT,
        shippingFee: SHIPPING_FEE
      })
    });

    const data = await res.json();
    if (data.success) {
      alert('🎉 ' + (data.message || 'Đặt hàng thành công! Cảm ơn bạn đã mua sắm tại TLB Badminton.'));
      window.location.href = 'orders.html';
    } else {
      alert(data.message || 'Không thể tạo đơn hàng.');
    }
  } catch (err) {
    alert('Lỗi kết nối Backend khi đặt hàng: ' + err.message);
  } finally {
    btn.textContent = originalText;
    btn.disabled = false;
  }
}

initCheckoutPage();