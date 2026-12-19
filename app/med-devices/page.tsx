import { OrderPageContent } from '../order/page';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  other: { 'color-scheme': 'light' },
};

// /order bilan bir xil, faqat narxlar doim chakana — dona narxi (MoySklad: "Цена Розничная")
export default function MedDevices() {
  return (
    <div style={{ colorScheme: 'light' }}>
      <OrderPageContent submitApiUrl="/api/order/submit" lockedPriceMode="retail" />
    </div>
  );
}
