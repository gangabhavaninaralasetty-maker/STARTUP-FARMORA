import { useState } from 'react';
import { X, Minus, Plus, Trash2, CheckCircle2, Truck, Store } from 'lucide-react';
import { apiFetch } from '../api';
import type { AuthUser, CartItem, CustomerProfile } from '../types';
import { SafeImage } from './SafeImage';

interface CartDrawerProps {
  open: boolean;
  items: CartItem[];
  user: AuthUser | null;
  customerProfile: CustomerProfile | null;
  onClose: () => void;
  onUpdateQty: (productId: number, qty: number) => void;
  onClearCart: () => void;
  onRequireLogin: () => void;
  onOrderPlaced: (orders: Array<{ id: number; order_code: string; total_amount: number; farm_name: string }>) => void;
}

export function CartDrawer({
  open,
  items,
  user,
  customerProfile,
  onClose,
  onUpdateQty,
  onClearCart,
  onRequireLogin,
  onOrderPlaced,
}: CartDrawerProps) {
  const [fulfillmentType, setFulfillmentType] = useState<'delivery' | 'pickup'>('delivery');
  const [deliveryAddress, setDeliveryAddress] = useState(customerProfile?.delivery_address || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [paymentMethod, setPaymentMethod] = useState<'demo_upi' | 'cod' | 'pay_at_farm'>('demo_upi');
  const [confirmDemoUpi, setConfirmDemoUpi] = useState(false);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [placedOrders, setPlacedOrders] = useState<Array<{ id: number; order_code: string; total_amount: number; farm_name: string }> | null>(null);

  if (!open) return null;

  // Group items by farmer to show transparent per-farmer order breakdown
  const farmerGroups = new Map<number, CartItem[]>();
  for (const item of items) {
    const list = farmerGroups.get(item.product.farmer_id) || [];
    list.push(item);
    farmerGroups.set(item.product.farmer_id, list);
  }

  const subtotal = items.reduce((s, i) => s + i.product.price_per_unit * i.quantity, 0);
  let totalDelivery = 0;
  if (fulfillmentType === 'delivery') {
    for (const group of farmerGroups.values()) {
      const groupSub = group.reduce((s, i) => s + i.product.price_per_unit * i.quantity, 0);
      totalDelivery += groupSub >= 500 ? 0 : 25;
    }
  }
  const grandTotal = subtotal + totalDelivery;

  async function handlePlaceOrder() {
    setError('');
    if (!user) {
      onRequireLogin();
      return;
    }
    if (user.role !== 'customer') {
      setError('Please sign in with a Customer account to place marketplace orders.');
      return;
    }
    const addrToSend = deliveryAddress.trim() || customerProfile?.delivery_address || '';
    if (fulfillmentType === 'delivery' && addrToSend.length < 5) {
      setError('Please enter your delivery street / village address.');
      return;
    }
    if (paymentMethod === 'demo_upi' && !confirmDemoUpi) {
      setError('Please tick the Demo UPI confirmation box, or choose Cash on Delivery / Pay at Farm.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{
        orders: Array<{ id: number; order_code: string; total_amount: number; farm_name: string }>;
      }>('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          items: items.map((i) => ({ productId: i.product.id, quantity: i.quantity })),
          fulfillment_type: fulfillmentType,
          delivery_address: addrToSend,
          customer_phone: phone.trim() || user.phone,
          payment_method: paymentMethod,
          confirm_demo_payment: paymentMethod === 'demo_upi' ? confirmDemoUpi : false,
          notes,
        }),
      });
      setPlacedOrders(res.orders);
      onClearCart();
      onOrderPlaced(res.orders);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to place order.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/45 flex justify-end">
      <div className="bg-white w-full max-w-md h-full flex flex-col border-l border-[#E3E7DF] shadow-2xl">
        <div className="px-6 py-4 border-b border-[#E3E7DF] flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-[#17221B]">Your Harvest Basket</h2>
            <p className="text-xs text-[#55635A]">Direct from local farmers · Transparent pricing</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setPlacedOrders(null);
              onClose();
            }}
            aria-label="Close basket"
            className="p-2 text-[#55635A] hover:text-[#17221B] rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {placedOrders ? (
            <div className="py-8 space-y-4">
              <div className="w-12 h-12 rounded-full bg-[#EEF4EE] text-[#14452F] flex items-center justify-center">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h3 className="font-display text-xl font-bold text-[#17221B]">Order Confirmed</h3>
              <p className="text-sm text-[#55635A]">
                Your order has been sent directly to the farm and inventory has been reserved.
              </p>
              <div className="divide-y divide-[#E3E7DF] border border-[#E3E7DF] rounded-lg">
                {placedOrders.map((ord) => (
                  <div key={ord.id} className="p-3.5 flex items-center justify-between text-sm">
                    <div>
                      <div className="font-mono font-semibold text-[#17221B]">{ord.order_code}</div>
                      <div className="text-xs text-[#55635A]">{ord.farm_name}</div>
                    </div>
                    <div className="font-mono font-semibold tabular-nums text-[#14452F]">
                      ₹{ord.total_amount.toFixed(0)}
                    </div>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  setPlacedOrders(null);
                  onClose();
                }}
                className="w-full py-2.5 text-sm font-semibold text-white bg-[#14452F] hover:bg-[#0E3423] rounded-lg cursor-pointer"
              >
                Continue Browsing
              </button>
            </div>
          ) : items.length === 0 ? (
            <div className="py-16 text-center space-y-2">
              <p className="text-sm font-medium text-[#17221B]">Your basket is empty</p>
              <p className="text-xs text-[#55635A]">
                Add fresh vegetables, fruits, grains, or pulses directly from nearby farmers.
              </p>
            </div>
          ) : (
            <>
              {error && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800 font-medium">
                  {error}
                </div>
              )}

              {/* Itemized List */}
              <div className="divide-y divide-[#E3E7DF] border border-[#E3E7DF] rounded-lg">
                {items.map((item) => (
                  <div key={item.product.id} className="p-3.5 flex gap-3 items-center">
                    <SafeImage
                      src={item.product.image_url}
                      alt={item.product.name}
                      className="w-16 h-16 rounded-md object-cover shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-[#17221B] truncate">{item.product.name}</p>
                      <p className="text-xs text-[#55635A] truncate">{item.product.farm_name}</p>
                      <p className="text-xs font-mono tabular-nums text-[#14452F] mt-1">
                        ₹{item.product.price_per_unit} / {item.product.unit}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onUpdateQty(item.product.id, item.quantity - 1)}
                        className="w-7 h-7 flex items-center justify-center border border-[#E3E7DF] rounded-md hover:bg-[#F2F4EF] cursor-pointer"
                        aria-label="Decrease quantity"
                      >
                        {item.quantity === 1 ? <Trash2 className="w-3.5 h-3.5 text-red-700" /> : <Minus className="w-3.5 h-3.5" />}
                      </button>
                      <span className="w-6 text-center text-xs font-mono tabular-nums font-semibold">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        disabled={item.quantity >= item.product.stock_quantity}
                        onClick={() => onUpdateQty(item.product.id, item.quantity + 1)}
                        className="w-7 h-7 flex items-center justify-center border border-[#E3E7DF] rounded-md hover:bg-[#F2F4EF] disabled:opacity-40 cursor-pointer"
                        aria-label="Increase quantity"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Fulfillment Toggle */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-[#17221B]">Fulfillment Option</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setFulfillmentType('delivery');
                      if (paymentMethod === 'pay_at_farm') setPaymentMethod('cod');
                    }}
                    className={`flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                      fulfillmentType === 'delivery'
                        ? 'border-[#14452F] bg-[#EEF4EE] text-[#14452F]'
                        : 'border-[#E3E7DF] text-[#55635A]'
                    }`}
                  >
                    <Truck className="w-4 h-4" />
                    Home Delivery
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFulfillmentType('pickup');
                      if (paymentMethod === 'cod') setPaymentMethod('pay_at_farm');
                    }}
                    className={`flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                      fulfillmentType === 'pickup'
                        ? 'border-[#14452F] bg-[#EEF4EE] text-[#14452F]'
                        : 'border-[#E3E7DF] text-[#55635A]'
                    }`}
                  >
                    <Store className="w-4 h-4" />
                    Farm Pickup (₹0)
                  </button>
                </div>
              </div>

              {fulfillmentType === 'delivery' && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-[#17221B] mb-1">Delivery Address</label>
                    <input
                      type="text"
                      value={deliveryAddress || customerProfile?.delivery_address || ''}
                      onChange={(e) => setDeliveryAddress(e.target.value)}
                      placeholder="House no, street, village / town"
                      className="w-full px-3 py-2 text-sm border border-[#E3E7DF] rounded-lg focus:outline-none focus:border-[#14452F]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#17221B] mb-1">Contact Mobile</label>
                    <input
                      type="tel"
                      value={phone || user?.phone || ''}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="10-digit mobile number"
                      className="w-full px-3 py-2 text-sm border border-[#E3E7DF] rounded-lg focus:outline-none focus:border-[#14452F]"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#17221B] mb-1">Order Note for Farmer</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional harvest or pickup timing note"
                  className="w-full px-3 py-2 text-sm border border-[#E3E7DF] rounded-lg focus:outline-none focus:border-[#14452F]"
                />
              </div>

              {/* Clearly Labeled Demo Payment Selection */}
              <div className="space-y-2 p-3.5 bg-[#FAFBF8] border border-[#E3E7DF] rounded-lg">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#17221B]">Payment Method</span>
                  <span className="text-[11px] font-mono text-[#7A4E2D]">MVP Demo Mode</span>
                </div>
                <div className="space-y-2 text-xs">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="pay_method"
                      checked={paymentMethod === 'demo_upi'}
                      onChange={() => setPaymentMethod('demo_upi')}
                    />
                    <span className="font-medium text-[#17221B]">
                      Demo UPI Payment (No real money charged)
                    </span>
                  </label>
                  {paymentMethod === 'demo_upi' && (
                    <label className="ml-5 flex items-start gap-2 text-[11px] text-[#55635A] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={confirmDemoUpi}
                        onChange={(e) => setConfirmDemoUpi(e.target.checked)}
                        className="mt-0.5"
                      />
                      <span>
                        Confirm simulated Demo UPI authorization for ₹{grandTotal.toFixed(0)} (for MVP testing only).
                      </span>
                    </label>
                  )}
                  {fulfillmentType === 'delivery' ? (
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="pay_method"
                        checked={paymentMethod === 'cod'}
                        onChange={() => setPaymentMethod('cod')}
                      />
                      <span className="font-medium text-[#17221B]">Cash on Delivery (Pay upon arrival)</span>
                    </label>
                  ) : (
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="pay_method"
                        checked={paymentMethod === 'pay_at_farm'}
                        onChange={() => setPaymentMethod('pay_at_farm')}
                      />
                      <span className="font-medium text-[#17221B]">Pay Direct at Farm Pickup</span>
                    </label>
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        {items.length > 0 && !placedOrders && (
          <div className="p-6 border-t border-[#E3E7DF] bg-[#FAFBF8] space-y-3">
            <div className="space-y-1.5 text-xs text-[#55635A]">
              <div className="flex justify-between">
                <span>Produce Subtotal ({farmerGroups.size} farm{farmerGroups.size > 1 ? 's' : ''})</span>
                <span className="font-mono tabular-nums text-[#17221B]">₹{subtotal.toFixed(0)}</span>
              </div>
              <div className="flex justify-between">
                <span>
                  {fulfillmentType === 'pickup'
                    ? 'Farm Pickup Fee'
                    : 'Local Delivery Fee (Free ₹500+/farm)'}
                </span>
                <span className="font-mono tabular-nums text-[#17221B]">₹{totalDelivery.toFixed(0)}</span>
              </div>
              <div className="flex justify-between text-sm font-semibold text-[#17221B] pt-1.5 border-t border-[#E3E7DF]">
                <span>Total Payable</span>
                <span className="font-mono tabular-nums text-[#14452F]">₹{grandTotal.toFixed(0)}</span>
              </div>
            </div>
            <button
              type="button"
              disabled={submitting}
              onClick={handlePlaceOrder}
              className="w-full py-3 px-4 text-sm font-semibold text-white bg-[#14452F] hover:bg-[#0E3423] disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
            >
              {submitting ? 'Placing Order...' : user ? `Place Direct Order · ₹${grandTotal.toFixed(0)}` : 'Sign In to Place Order'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
