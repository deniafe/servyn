"use client";

import type { DisputeWithBooking } from "@servyn/domain-disputes";
import { DisputesListClient } from "./DisputesListClient";

interface Props {
  disputes: DisputeWithBooking[];
}

export function VendorDisputesClient({ disputes }: Props) {
  return <DisputesListClient disputes={disputes} basePath="/vendor/disputes" />;
}
