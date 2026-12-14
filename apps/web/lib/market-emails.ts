import "server-only";

/**
 * U24 commerce email templates (plain-text, Resend-ready).
 * Terminology discipline: "protected payment", never "escrow"; no release-window
 * claims — the product fulfilment release window is owned by U28 policy work.
 */

export function buildBulkEnquirySellerEmail(input: {
  sellerName: string;
  productName: string;
  qty: number;
  message: string;
  contactNote?: string;
}): { subject: string; text: string } {
  const contact = input.contactNote ? `\nContact note: ${input.contactNote}` : "";
  return {
    subject: `New bulk enquiry for ${input.productName}`,
    text: [
      `Hi ${input.sellerName},`,
      "",
      `A customer has submitted a bulk enquiry for ${input.productName}.`,
      `Quantity requested: ${input.qty}`,
      "",
      "Their message:",
      input.message,
      contact,
      "",
      "Reply from your Servyn seller dashboard to send a quote.",
    ].join("\n"),
  };
}

export function buildBulkEnquiryCustomerEmail(input: {
  productName: string;
  sellerName: string;
}): { subject: string; text: string } {
  return {
    subject: `Your bulk enquiry for ${input.productName} was sent`,
    text: [
      "Thanks for your enquiry.",
      "",
      `${input.sellerName} has received your bulk enquiry for ${input.productName} and will reply with a quote.`,
      "You can follow the enquiry from your Servyn messages.",
    ].join("\n"),
  };
}

export function buildBackInStockEmail(input: {
  productName: string;
  productUrl: string;
}): { subject: string; text: string } {
  return {
    subject: `${input.productName} is back in stock`,
    text: [
      "Good news — the item you were waiting for is back in stock.",
      "",
      `${input.productName}: ${input.productUrl}`,
      "",
      "Orders are covered by Servyn protected payment, held by Stripe until your order is confirmed as delivered.",
    ].join("\n"),
  };
}
