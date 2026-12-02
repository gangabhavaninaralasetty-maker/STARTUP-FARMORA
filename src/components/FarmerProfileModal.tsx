import { useEffect, useState, type FormEvent } from 'react';
import { X, ShieldCheck, MapPin, Star, Send, MessageSquare } from 'lucide-react';
import { apiFetch } from '../api';
import type { AuthUser, FarmerProfile, Product } from '../types';
import { SafeImage } from './SafeImage';

interface FarmerProfileModalProps {
  farmerId: number | null;
  distanceKm: number | null | undefined;
  user: AuthUser | null;
  onClose: () => void;
  onAddToCart: (product: Product) => void;
  onRequireLogin: () => void;
}

interface ReviewItem {
  id: number;
  rating: number;
  comment: string;
  created_at: string;
  customer_name: string;
}

export function FarmerProfileModal({
  farmerId,
  distanceKm,
  user,
  onClose,
  onAddToCart,
  onRequireLogin,
}: FarmerProfileModalProps) {
  const [farmer, setFarmer] = useState<FarmerProfile | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [messageText, setMessageText] = useState('');
  const [msgFeedback, setMsgFeedback] = useState('');

  useEffect(() => {
    if (!farmerId) return;
    setLoading(true);
    setMsgFeedback('');
    apiFetch<{ farmer: FarmerProfile; products: Product[]; reviews: ReviewItem[] }>(
      `/api/marketplace/farmers/${farmerId}`
    )
      .then((data) => {
        setFarmer(data.farmer);
        setProducts(data.products);
        setReviews(data.reviews);
      })
      .finally(() => setLoading(false));
  }, [farmerId]);

  if (!farmerId) return null;

  async function handleSendMessage(e: FormEvent) {
    e.preventDefault();
    if (!farmer) return;
    if (!user) {
      onRequireLogin();
      return;
    }
    if (!messageText.trim()) return;
    try {
      await apiFetch('/api/messages', {
        method: 'POST',
        body: JSON.stringify({
          receiver_user_id: farmer.user_id,
          farmer_id: farmer.id,
          body: messageText.trim(),
        }),
      });
      setMessageText('');
      setMsgFeedback('Message sent directly to the farmer. Check My Portal → Messages for replies.');
    } catch (err) {
      setMsgFeedback(err instanceof Error ? err.message : 'Unable to send message.');
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-[#E3E7DF] rounded-xl w-full max-w-3xl shadow-2xl overflow-hidden my-8">
        <div className="px-6 py-4 border-b border-[#E3E7DF] flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-[#17221B]">
            {farmer?.farm_name || 'Farmer Profile'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close farmer profile"
            className="p-2 text-[#55635A] hover:text-[#17221B] rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {loading || !farmer ? (
          <div className="p-10 text-center text-sm text-[#55635A]">Loading farm details...</div>
        ) : (
          <div className="p-6 space-y-6 max-h-[80vh] overflow-y-auto">
            {/* Farmer Summary Header */}
            <div className="flex flex-col sm:flex-row gap-5 items-start">
              <SafeImage
                src={farmer.profile_photo || farmer.farm_photo}
                alt={farmer.farmer_name || farmer.farm_name}
                className="w-24 h-24 rounded-lg object-cover shrink-0 border border-[#E3E7DF]"
              />
              <div className="flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#55635A]">
                  <span>{farmer.farmer_name}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {farmer.district_name} District
                  </span>
                  {distanceKm !== null && distanceKm !== undefined && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums text-[#14452F] font-medium">
                        {distanceKm} km away
                      </span>
                    </>
                  )}
                </div>
                <h3 className="font-display text-2xl font-bold text-[#17221B]">{farmer.farm_name}</h3>
                <p className="text-sm text-[#55635A]">{farmer.bio || 'Direct harvest supplier on Farmora.'}</p>

                <div className="flex flex-wrap items-center gap-4 pt-1 text-xs">
                  {farmer.verification_status === 'verified' ? (
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#14452F]">
                      <ShieldCheck className="w-4 h-4" />
                      Verified Farmer (Docs Checked)
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 font-medium text-[#7A4E2D]">
                      Verification Pending Admin Review
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 text-[#55635A]">
                    <MapPin className="w-3.5 h-3.5" />
                    {farmer.village_address}
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[#17221B]">
                    <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                    {farmer.review_count > 0
                      ? `${farmer.rating_avg.toFixed(1)} (${farmer.review_count} reviews)`
                      : 'New Farmer'}
                  </span>
                </div>
              </div>
            </div>

            {/* Active Products from this Farmer */}
            <div className="pt-4 border-t border-[#E3E7DF]">
              <h4 className="font-display text-base font-semibold text-[#17221B] mb-3">
                Available Harvest ({products.length})
              </h4>
              {products.length === 0 ? (
                <p className="text-sm text-[#55635A]">No active harvest listed right now.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {products.map((prod) => (
                    <div
                      key={prod.id}
                      className="flex items-center gap-3 p-3 border border-[#E3E7DF] rounded-lg"
                    >
                      <SafeImage
                        src={prod.image_url}
                        alt={prod.name}
                        className="w-16 h-16 rounded-md object-cover shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-[#17221B] truncate">{prod.name}</p>
                        <p className="text-xs text-[#55635A] font-mono tabular-nums">
                          ₹{prod.price_per_unit} / {prod.unit} · {prod.stock_quantity} left
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onAddToCart({
                            ...prod,
                            farm_name: farmer.farm_name,
                            farmer_name: farmer.farmer_name || '',
                            district_name: farmer.district_name || '',
                            village_address: farmer.village_address,
                            verification_status: farmer.verification_status,
                            rating_avg: farmer.rating_avg,
                            review_count: farmer.review_count,
                          })
                        }
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-[#14452F] hover:bg-[#0E3423] rounded-md shrink-0 cursor-pointer"
                      >
                        Add
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Direct Farmer-Customer Messaging */}
            <div className="pt-4 border-t border-[#E3E7DF]">
              <h4 className="font-display text-base font-semibold text-[#17221B] mb-2 flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-[#14452F]" />
                Message Farmer Directly
              </h4>
              <form onSubmit={handleSendMessage} className="flex gap-2">
                <input
                  type="text"
                  value={messageText}
                  onChange={(e) => setMessageText(e.target.value)}
                  placeholder="Ask about harvest time, bulk restaurant pricing, or pickup hours..."
                  className="flex-1 px-3 py-2 text-sm border border-[#E3E7DF] rounded-lg focus:outline-none focus:border-[#14452F]"
                />
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#14452F] hover:bg-[#0E3423] rounded-lg inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  Send
                </button>
              </form>
              {msgFeedback && <p className="text-xs text-[#14452F] mt-2 font-medium">{msgFeedback}</p>}
            </div>

            {/* Customer Reviews */}
            <div className="pt-4 border-t border-[#E3E7DF]">
              <h4 className="font-display text-base font-semibold text-[#17221B] mb-3">
                Verified Customer Reviews
              </h4>
              {reviews.length === 0 ? (
                <p className="text-xs text-[#55635A]">No reviews yet for this farm.</p>
              ) : (
                <div className="space-y-3">
                  {reviews.map((rev) => (
                    <div key={rev.id} className="p-3 bg-[#FAFBF8] border border-[#E3E7DF] rounded-lg">
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="font-semibold text-[#17221B]">{rev.customer_name}</span>
                        <span className="font-mono text-amber-700">{rev.rating}/5 ★</span>
                      </div>
                      <p className="text-sm text-[#55635A]">{rev.comment}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
