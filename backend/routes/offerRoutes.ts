import { Router } from 'express';
import { getDb } from '../config/db.ts';
import { asNumber, asString } from '../utils/security.ts';
import { requireUser, type AuthRequest } from '../middleware/auth.ts';

const router = Router();

export async function evaluateCoupon(codeRaw: string, cartAmount: number, userId?: string) {
  const code = codeRaw.trim().toUpperCase();
  if (!code) return { valid: false as const, error: 'Enter a coupon code.' };

  const db = getDb();
  const coupon = await db.coupons.findOne({ code });
  if (!coupon || !coupon.isActive) {
    return { valid: false as const, error: 'Invalid or inactive coupon code.' };
  }

  const now = new Date();
  if (coupon.validFrom && new Date(coupon.validFrom) > now) {
    return { valid: false as const, error: 'This coupon is not active yet.' };
  }
  if (coupon.validUntil && new Date(coupon.validUntil) < now) {
    return { valid: false as const, error: 'This coupon has expired.' };
  }
  if (cartAmount < Number(coupon.minAmount || 0)) {
    return {
      valid: false as const,
      error: `Minimum booking amount for ${code} is ₹${coupon.minAmount}.`,
    };
  }

  if (userId) {
    const usedBy = coupon.usedBy || {};
    const timesUsed = Number(usedBy[userId] || 0);
    if (coupon.maxUsesPerUser && timesUsed >= Number(coupon.maxUsesPerUser)) {
      return {
        valid: false as const,
        error: `You have already reached the usage limit for ${code}.`,
      };
    }
  }

  let discount = 0;
  if (coupon.discountType === 'percent') {
    discount = Math.round((cartAmount * Number(coupon.discountValue)) / 100);
    if (coupon.maxDiscount) discount = Math.min(discount, Number(coupon.maxDiscount));
  } else {
    discount = Math.min(cartAmount, Number(coupon.discountValue));
  }

  return {
    valid: true as const,
    code: coupon.code,
    title: coupon.title,
    discountType: coupon.discountType,
    discountValue: coupon.discountValue,
    discountAmount: discount,
    finalAmount: Math.max(0, cartAmount - discount),
  };
}

router.get('/', async (_req, res) => {
  const db = getDb();
  const now = new Date();
  const offers = await db.offers.find({ isActive: true }).toArray();
  const activeOffers = offers.filter((o) => !o.validUntil || new Date(o.validUntil) >= now);
  res.json({ offers: activeOffers });
});

router.post('/validate', requireUser, async (req: AuthRequest, res) => {
  const code = asString(req.body?.code, 32);
  const amount = asNumber(req.body?.amount, 0, 0, 100000);
  const result = await evaluateCoupon(code, amount, req.userId);
  if (!result.valid) {
    res.status(400).json(result);
    return;
  }
  res.json(result);
});

export default router;
