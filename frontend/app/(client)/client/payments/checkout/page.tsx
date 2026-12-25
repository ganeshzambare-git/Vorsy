import * as React from "react";

import { PaymentCheckoutView } from "@/components/finance/payment-checkout-view";

export default function ClientPaymentCheckoutPage() {
  return (
    <React.Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading checkout...</div>}>
      <PaymentCheckoutView />
    </React.Suspense>
  );
}
