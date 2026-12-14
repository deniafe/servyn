import "server-only";

export const DOMAIN_MODULE = "gdpr" as const;

export {
  createGdprRepository,
  ERASURE_TICKET_SUBJECT,
  type DeletionBlocker,
  type ErasureRequestState,
  type GdprRepository,
} from "./repository";
