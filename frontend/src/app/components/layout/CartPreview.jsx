import React, { useState } from "react";
import { Link, useNavigate } from "react-router";
import { BookOpen, LoaderCircle, ShoppingCart, Trash2, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import { useCart } from "../../hooks/useCart.jsx";
import { formatVnd } from "../../utils/shared/formatVnd.js";
import { mediaSrc } from "../../utils/shared/mediaUrl.js";
import "../../../styles/notifications.css";
import "../../../styles/cart-preview.css";

/** Popup xem nhanh giỏ hàng trên navbar; trang đầy đủ ở `/cart`. */
export function CartPreview({ triggerClassName = "", active = false }) {
  const { cart, loading, error, refresh, remove } = useCart();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [removing, setRemoving] = useState("");
  const [removeError, setRemoveError] = useState("");
  const count = cart.items.length;

  const handleOpenChange = (next) => {
    setOpen(next);
    if (next) {
      setRemoveError("");
      void refresh();
    }
  };

  const go = (path) => {
    setOpen(false);
    navigate(path);
  };

  const removeItem = async (courseId) => {
    setRemoving(courseId);
    setRemoveError("");
    try {
      await remove(courseId);
    } catch (err) {
      setRemoveError(err?.message || "Không xóa được khóa học. Thử lại sau.");
    } finally {
      setRemoving("");
    }
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Giỏ hàng, ${count} khóa học`}
          aria-current={active ? "page" : undefined}
          title="Giỏ hàng"
          className={triggerClassName}
        >
          <ShoppingCart className="size-5" />
          {count > 0 && (
            <span
              aria-hidden="true"
              className="absolute -right-1 -top-1 flex size-4 items-center justify-center rounded-full bg-[#93f72b] text-[10px] font-bold text-slate-900"
            >
              {count > 99 ? "99+" : count}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="bottom"
        align="end"
        sideOffset={12}
        collisionPadding={12}
        className="notification-center cart-preview"
        aria-labelledby="cart-preview-title"
      >
        <header className="notification-header">
          <h2 id="cart-preview-title">
            Giỏ hàng{count > 0 && <span className="cart-preview-count">{count} khóa học</span>}
          </h2>
          <div className="notification-header-actions">
            <button type="button" className="notification-close" aria-label="Đóng giỏ hàng" onClick={() => setOpen(false)}>
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        </header>

        {(error || removeError) && (
          <p className="cart-preview-error" role="alert">{removeError || error}</p>
        )}

        {cart.pendingOrder && (
          <p className="cart-preview-pending">
            Bạn có đơn <strong>{cart.pendingOrder.orderRef}</strong> đang chờ thanh toán.
          </p>
        )}

        {loading && !count ? (
          <div className="cart-preview-loading" role="status" aria-label="Đang tải giỏ hàng">
            <LoaderCircle size={18} className="notification-delete-spinner" aria-hidden="true" />
          </div>
        ) : count ? (
          <ul className="cart-preview-list notification-scroll">
            {cart.items.map((item) => (
              <li key={item.courseId} className="cart-preview-item">
                <Link to={`/courses/${item.courseId}`} className="cart-preview-thumb" onClick={() => setOpen(false)} tabIndex={-1} aria-hidden="true">
                  {item.thumbnail ? <img src={mediaSrc(item.thumbnail)} alt="" /> : <BookOpen size={18} />}
                </Link>
                <div className="cart-preview-info">
                  <Link to={`/courses/${item.courseId}`} className="cart-preview-title" onClick={() => setOpen(false)}>
                    {item.title}
                  </Link>
                  {item.mentorName && <span className="cart-preview-mentor">{item.mentorName}</span>}
                  {item.available ? (
                    <span className="cart-preview-price">
                      {formatVnd(item.price, { freeLabel: "Miễn phí" })}
                      {item.discountAmount > 0 && <s>{formatVnd(item.originalPrice)}</s>}
                    </span>
                  ) : (
                    <span className="cart-preview-unavailable">Đã tạm ngừng bán</span>
                  )}
                </div>
                <button
                  type="button"
                  className="cart-preview-remove"
                  aria-label={`Xóa ${item.title} khỏi giỏ hàng`}
                  title="Xóa khỏi giỏ hàng"
                  disabled={Boolean(removing)}
                  onClick={() => removeItem(item.courseId)}
                >
                  {removing === item.courseId ? (
                    <LoaderCircle size={15} className="notification-delete-spinner" aria-hidden="true" />
                  ) : (
                    <Trash2 size={15} aria-hidden="true" />
                  )}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <div className="notification-empty" role="status">
            <span className="notification-empty-icon" aria-hidden="true"><ShoppingCart size={20} strokeWidth={1.8} /></span>
            <div>
              <h3>Giỏ hàng trống</h3>
              <p>Thêm khóa học bạn quan tâm để thanh toán một lần.</p>
            </div>
          </div>
        )}

        <footer className="cart-preview-footer">
          {count > 0 && (
            <div className="cart-preview-total">
              <span>Tạm tính</span>
              <strong>{formatVnd(cart.totalAmount)}</strong>
            </div>
          )}
          {count > 0 || cart.pendingOrder ? (
            <button type="button" className="cart-preview-cta" onClick={() => go("/cart")}>
              Xem giỏ hàng
            </button>
          ) : (
            <button type="button" className="cart-preview-cta" onClick={() => go("/courses")}>
              Khám phá khóa học
            </button>
          )}
        </footer>
      </PopoverContent>
    </Popover>
  );
}
