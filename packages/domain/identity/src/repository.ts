import "server-only";
import { and, eq, gt, inArray, isNull, or, sql } from "drizzle-orm";
import type { DbExecutor } from "@servyn/db";
import {
  users,
  customerProfiles,
  vendorProfiles,
  vendorMembers,
  vendorInvitations,
  adminInvitations,
  verifications,
  safeguardingReports,
  type UserRow,
  type NewUserRow,
  type CustomerProfileRow,
  type NewCustomerProfileRow,
  type VendorProfileRow,
  type NewVendorProfileRow,
  type VendorMemberRow,
  type NewVendorMemberRow,
  type VerificationRow,
  type NewVerificationRow,
  type SafeguardingReportRow,
  type NewSafeguardingReportRow,
} from "@servyn/db";
import {
  asUserId,
  asCustomerId,
  asVendorId,
  asVendorMemberId,
  asBookingId,
  asVerificationId,
  asSafeguardingReportId,
  newUlid,
  type UserId,
  type CustomerId,
  type VendorId,
  type VendorMemberId,
  type BookingId,
  type VerificationId,
  type SafeguardingReportId,
} from "@servyn/core";
import {
  ConsentPreferencesSchema,
  DefaultLocationSchema,
  VerificationMetadataSchema,
  type ConsentPreferences,
  type DefaultLocation,
  type VerificationMetadata,
} from "./schema";
import {
  AdminRoleSchema,
  NotificationPreferencesSchema,
  SellerStorefrontSchema,
  type AdminRole,
  type NotificationPreferences,
} from "@servyn/shared";

// ── Domain types ──────────────────────────────────────────────────────────────

export interface User {
  id: UserId;
  clerkUserId: string;
  email: string;
  phone: string | null;
  status: "active" | "suspended" | "deleted";
  isAdmin: boolean;
  adminRoles: AdminRole[];
  consentPreferences: ConsentPreferences | null;
  notificationPreferences: NotificationPreferences;
  // U31: tracks the last policy version the user explicitly accepted
  lastAcceptedPolicyVersionId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CustomerProfile {
  id: CustomerId;
  userId: UserId;
  displayName: string;
  defaultLocation: DefaultLocation | null;
  ageConfirmedAt: Date | null;
  marketingOptIn: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface VendorProfile {
  id: VendorId;
  userId: UserId;
  businessName: string;
  slug: string;
  description: string | null;
  serviceArea: string | null; // WKT string from PostGIS
  stripeAccountId: string | null;
  connectChargesEnabled: boolean;
  connectPayoutsEnabled: boolean;
  connectDetailsSubmitted: boolean;
  isSeller: boolean;
  verificationStatus: "unverified" | "pending" | "verified" | "rejected";
  ratingAvg: number; // stored * 100 (e.g. 450 = 4.50)
  ratingCount: number;
  // U21: safeguarding policy acceptance timestamp (childcare enhanced tier)
  safeguardingPolicyAcceptedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface VendorMember {
  id: VendorMemberId;
  vendorId: VendorId;
  userId: UserId;
  role: "owner" | "member";
  createdAt: Date;
}

export interface Verification {
  id: VerificationId;
  vendorId: VendorId;
  kind: "identity" | "business" | "dbs" | "qualification" | "reference" | "insurance";
  state: "unverified" | "pending" | "verified" | "rejected" | "expired";
  objectKey: string | null;
  expiresOn: Date | null;
  metadata: VerificationMetadata | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface SafeguardingReport {
  id: SafeguardingReportId;
  bookingId: BookingId | null;
  reporterId: UserId;
  description: string;
  state: "open" | "under_review" | "resolved" | "closed";
  createdAt: Date;
}

// ── Row-to-domain mappers ─────────────────────────────────────────────────────

function parseAdminRoles(raw: unknown): AdminRole[] {
  if (!Array.isArray(raw)) return [];
  const parsed: AdminRole[] = [];
  for (const item of raw) {
    const res = AdminRoleSchema.safeParse(item);
    if (res.success && !parsed.includes(res.data)) {
      parsed.push(res.data);
    }
  }
  return parsed;
}

export function mapUser(row: UserRow): User {
  const consentPreferences =
    row.consentPreferences !== null && row.consentPreferences !== undefined
      ? ConsentPreferencesSchema.parse(row.consentPreferences)
      : null;
  const notificationPreferences = NotificationPreferencesSchema.parse(
    row.notificationPreferences ?? {},
  );

  return {
    id: asUserId(row.id),
    clerkUserId: row.clerkUserId,
    email: row.email,
    phone: row.phone ?? null,
    status: row.status,
    isAdmin: row.isAdmin,
    adminRoles: parseAdminRoles(row.adminRoles),
    consentPreferences,
    notificationPreferences,
    lastAcceptedPolicyVersionId: row.lastAcceptedPolicyVersionId ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function mapCustomerProfile(row: CustomerProfileRow): CustomerProfile {
  const defaultLocation =
    row.defaultLocation !== null && row.defaultLocation !== undefined
      ? DefaultLocationSchema.parse(row.defaultLocation)
      : null;

  return {
    id: asCustomerId(row.id),
    userId: asUserId(row.userId),
    displayName: row.displayName,
    defaultLocation,
    ageConfirmedAt: row.ageConfirmedAt ?? null,
    marketingOptIn: row.marketingOptIn,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function mapVendorProfile(row: VendorProfileRow): VendorProfile {
  return {
    id: asVendorId(row.id),
    userId: asUserId(row.userId),
    businessName: row.businessName,
    slug: row.slug,
    description: row.description ?? null,
    serviceArea: row.serviceArea ?? null,
    stripeAccountId: row.stripeAccountId ?? null,
    connectChargesEnabled: row.connectChargesEnabled,
    connectPayoutsEnabled: row.connectPayoutsEnabled,
    connectDetailsSubmitted: row.connectDetailsSubmitted,
    isSeller: row.isSeller,
    verificationStatus: row.verificationStatus,
    ratingAvg: row.ratingAvg,
    ratingCount: row.ratingCount,
    safeguardingPolicyAcceptedAt: row.safeguardingPolicyAcceptedAt ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function mapVendorMember(row: VendorMemberRow): VendorMember {
  return {
    id: asVendorMemberId(row.id),
    vendorId: asVendorId(row.vendorId),
    userId: asUserId(row.userId),
    role: row.role,
    createdAt: row.createdAt,
  };
}

export function mapVerification(row: VerificationRow): Verification {
  const metadata =
    row.metadata !== null && row.metadata !== undefined
      ? VerificationMetadataSchema.parse(row.metadata)
      : null;

  return {
    id: asVerificationId(row.id),
    vendorId: asVendorId(row.vendorId),
    kind: row.kind,
    state: row.state,
    objectKey: row.objectKey ?? null,
    expiresOn: row.expiresOn ?? null,
    metadata,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function mapSafeguardingReport(row: SafeguardingReportRow): SafeguardingReport {
  return {
    id: asSafeguardingReportId(row.id),
    bookingId: row.bookingId ? asBookingId(row.bookingId) : null,
    reporterId: asUserId(row.reporterId),
    description: row.description,
    state: row.state,
    createdAt: row.createdAt,
  };
}

// ── Repository factory ────────────────────────────────────────────────────────

export function createIdentityRepository(executor: DbExecutor) {
  return {
    // ── Users ───────────────────────────────────────────────────────────────

    async insertUser(data: Omit<NewUserRow, "id">): Promise<User> {
      const id = newUlid();
      const [row] = await executor
        .insert(users)
        .values({ ...data, id })
        .returning();
      if (!row) throw new Error("Insert user returned no row");
      return mapUser(row);
    },

    async findUserById(id: UserId): Promise<User | null> {
      const [row] = await executor.select().from(users).where(eq(users.id, id)).limit(1);
      return row ? mapUser(row) : null;
    },

    async findUserByClerkId(clerkUserId: string): Promise<User | null> {
      const [row] = await executor
        .select()
        .from(users)
        .where(eq(users.clerkUserId, clerkUserId))
        .limit(1);
      return row ? mapUser(row) : null;
    },

    async findUserByEmail(email: string): Promise<User | null> {
      const normalized = email.trim().toLowerCase();
      const [row] = await executor
        .select()
        .from(users)
        .where(sql`LOWER(${users.email}) = ${normalized}`)
        .limit(1);
      return row ? mapUser(row) : null;
    },

    async upsertUserByClerkId(data: {
      clerkUserId: string;
      email: string;
      phone?: string | null;
    }): Promise<User> {
      const now = new Date();

      // 1. Existing user with matching clerkUserId -> update email/phone
      const [existingByClerk] = await executor
        .select()
        .from(users)
        .where(eq(users.clerkUserId, data.clerkUserId))
        .limit(1);

      if (existingByClerk) {
        const [updated] = await executor
          .update(users)
          .set({
            email: data.email,
            phone: data.phone ?? null,
            updatedAt: now,
          })
          .where(eq(users.id, existingByClerk.id))
          .returning();
        if (!updated) throw new Error("Update user by clerkUserId returned no row");
        return mapUser(updated);
      }

      // 2. Recreated Clerk account with the same email -> re-link clerkUserId cleanly
      const [existingByEmail] = await executor
        .select()
        .from(users)
        .where(eq(users.email, data.email))
        .limit(1);

      if (existingByEmail) {
        const [relinked] = await executor
          .update(users)
          .set({
            clerkUserId: data.clerkUserId,
            phone: data.phone ?? null,
            status: existingByEmail.status === "deleted" ? "active" : existingByEmail.status,
            updatedAt: now,
          })
          .where(eq(users.id, existingByEmail.id))
          .returning();
        if (!relinked) throw new Error("Relink user by email returned no row");
        return mapUser(relinked);
      }

      // 3. New user -> insert with onConflictDoUpdate on clerkUserId for concurrency safety
      const id = newUlid();
      const [row] = await executor
        .insert(users)
        .values({
          id,
          clerkUserId: data.clerkUserId,
          email: data.email,
          phone: data.phone ?? null,
          status: "active",
        })
        .onConflictDoUpdate({
          target: users.clerkUserId,
          set: {
            email: data.email,
            phone: data.phone ?? null,
            updatedAt: now,
          },
        })
        .returning();
      if (!row) throw new Error("Upsert user returned no row");
      return mapUser(row);
    },

    async markUserDeletedByClerkId(clerkUserId: string): Promise<User | null> {
      const [row] = await executor
        .update(users)
        .set({ status: "deleted", updatedAt: new Date() })
        .where(eq(users.clerkUserId, clerkUserId))
        .returning();
      return row ? mapUser(row) : null;
    },

    async updateUserConsentPreferences(
      userId: UserId,
      consentPreferences: ConsentPreferences,
    ): Promise<User> {
      const [row] = await executor
        .update(users)
        .set({ consentPreferences, updatedAt: new Date() })
        .where(eq(users.id, userId))
        .returning();
      if (!row) throw new Error("Update user consent preferences returned no row");
      return mapUser(row);
    },

    async updateUserNotificationPreferences(
      userId: UserId,
      notificationPreferences: Record<string, unknown>,
    ): Promise<User> {
      const [row] = await executor
        .update(users)
        .set({ notificationPreferences, updatedAt: new Date() })
        .where(eq(users.id, userId))
        .returning();
      if (!row) throw new Error("Update user notification preferences returned no row");
      return mapUser(row);
    },

    // U31: record the most recent policy version the user has explicitly accepted
    async updateLastAcceptedPolicyVersion(
      userId: UserId,
      policyVersionId: string,
    ): Promise<void> {
      await executor
        .update(users)
        .set({ lastAcceptedPolicyVersionId: policyVersionId, updatedAt: new Date() })
        .where(eq(users.id, userId));
    },

    async ensureCustomerProfile(userId: UserId, displayName: string): Promise<CustomerProfile> {
      const id = newUlid();
      await executor
        .insert(customerProfiles)
        .values({
          id,
          userId,
          displayName,
          defaultLocation: null,
        })
        .onConflictDoNothing({
          target: customerProfiles.userId,
        });

      const [row] = await executor
        .select()
        .from(customerProfiles)
        .where(eq(customerProfiles.userId, userId))
        .limit(1);
      if (!row) throw new Error("Ensure customer profile returned no row");
      return mapCustomerProfile(row);
    },

    async updateCustomerProfileDisplayName(
      userId: UserId,
      displayName: string,
    ): Promise<CustomerProfile> {
      const [row] = await executor
        .update(customerProfiles)
        .set({ displayName, updatedAt: new Date() })
        .where(eq(customerProfiles.userId, userId))
        .returning();
      if (!row) throw new Error("Update customer profile returned no row");
      return mapCustomerProfile(row);
    },

    async updateCustomerProfilePreferences(
      userId: UserId,
      input: {
        displayName?: string;
        ageConfirmed18Plus?: boolean;
        marketingOptIn?: boolean;
        defaultLocation?: DefaultLocation;
      },
    ): Promise<CustomerProfile> {
      const updates: {
        displayName?: string;
        ageConfirmedAt?: Date;
        marketingOptIn?: boolean;
        defaultLocation?: DefaultLocation;
        updatedAt: Date;
      } = { updatedAt: new Date() };

      if (input.displayName !== undefined) {
        updates.displayName = input.displayName;
      }
      if (input.ageConfirmed18Plus === true) {
        updates.ageConfirmedAt = new Date();
      }
      if (input.marketingOptIn !== undefined) {
        updates.marketingOptIn = input.marketingOptIn;
      }
      if (input.defaultLocation !== undefined) {
        updates.defaultLocation = input.defaultLocation;
      }

      const [row] = await executor
        .update(customerProfiles)
        .set(updates)
        .where(eq(customerProfiles.userId, userId))
        .returning();
      if (!row) throw new Error("Update customer profile preferences returned no row");
      return mapCustomerProfile(row);
    },

    async enableSellerOnVendorProfile(userId: UserId): Promise<VendorProfile> {
      const [row] = await executor
        .update(vendorProfiles)
        .set({ isSeller: true, updatedAt: new Date() })
        .where(eq(vendorProfiles.userId, userId))
        .returning();
      if (!row) throw new Error("Enable seller on vendor profile returned no row");
      return mapVendorProfile(row);
    },

    async findIdentityWithRolesByClerkId(clerkUserId: string): Promise<{
      user: User;
      customerProfile: CustomerProfile | null;
      vendorProfile: VendorProfile | null;
    } | null> {
      const [userRow] = await executor
        .select()
        .from(users)
        .where(eq(users.clerkUserId, clerkUserId))
        .limit(1);
      if (!userRow) return null;

      const [customerRow] = await executor
        .select()
        .from(customerProfiles)
        .where(eq(customerProfiles.userId, userRow.id))
        .limit(1);

      const [vendorRow] = await executor
        .select()
        .from(vendorProfiles)
        .where(eq(vendorProfiles.userId, userRow.id))
        .limit(1);

      return {
        user: mapUser(userRow),
        customerProfile: customerRow ? mapCustomerProfile(customerRow) : null,
        vendorProfile: vendorRow ? mapVendorProfile(vendorRow) : null,
      };
    },

    // ── Customer profiles ───────────────────────────────────────────────────

    async insertCustomerProfile(
      data: Omit<NewCustomerProfileRow, "id" | "defaultLocation"> & {
        defaultLocation?: DefaultLocation;
      },
    ): Promise<CustomerProfile> {
      const id = newUlid();
      const [row] = await executor
        .insert(customerProfiles)
        .values({
          ...data,
          id,
          defaultLocation: data.defaultLocation ?? null,
        })
        .returning();
      if (!row) throw new Error("Insert customer profile returned no row");
      return mapCustomerProfile(row);
    },

    async findCustomerProfileByUserId(userId: UserId): Promise<CustomerProfile | null> {
      const [row] = await executor
        .select()
        .from(customerProfiles)
        .where(eq(customerProfiles.userId, userId))
        .limit(1);
      return row ? mapCustomerProfile(row) : null;
    },

    async findCustomerProfilesByUserIds(
      userIds: ReadonlyArray<UserId>,
    ): Promise<CustomerProfile[]> {
      if (userIds.length === 0) return [];
      const rows = await executor
        .select()
        .from(customerProfiles)
        .where(inArray(customerProfiles.userId, [...userIds]));
      return rows.map(mapCustomerProfile);
    },

    // ── Vendor profiles ─────────────────────────────────────────────────────

    async insertVendorProfile(data: Omit<NewVendorProfileRow, "id">): Promise<VendorProfile> {
      const id = newUlid();
      const [row] = await executor
        .insert(vendorProfiles)
        .values({ ...data, id })
        .returning();
      if (!row) throw new Error("Insert vendor profile returned no row");
      return mapVendorProfile(row);
    },

    async findVendorProfileByUserId(userId: UserId): Promise<VendorProfile | null> {
      const [row] = await executor
        .select()
        .from(vendorProfiles)
        .where(eq(vendorProfiles.userId, userId))
        .limit(1);
      return row ? mapVendorProfile(row) : null;
    },

    async findVendorProfileBySlug(slug: string): Promise<VendorProfile | null> {
      const [row] = await executor
        .select()
        .from(vendorProfiles)
        .where(eq(vendorProfiles.slug, slug))
        .limit(1);
      return row ? mapVendorProfile(row) : null;
    },

    // ── Vendor members ──────────────────────────────────────────────────────

    async insertVendorMember(data: Omit<NewVendorMemberRow, "id">): Promise<VendorMember> {
      const id = newUlid();
      const [row] = await executor
        .insert(vendorMembers)
        .values({ ...data, id })
        .returning();
      if (!row) throw new Error("Insert vendor member returned no row");
      return mapVendorMember(row);
    },

    async findVendorMembersByVendorId(vendorId: VendorId): Promise<VendorMember[]> {
      const rows = await executor
        .select()
        .from(vendorMembers)
        .where(eq(vendorMembers.vendorId, vendorId));
      return rows.map(mapVendorMember);
    },

    // ── Verifications ───────────────────────────────────────────────────────

    async insertVerification(
      data: Omit<NewVerificationRow, "id" | "metadata"> & {
        metadata?: VerificationMetadata;
      },
    ): Promise<Verification> {
      const id = newUlid();
      const [row] = await executor
        .insert(verifications)
        .values({
          ...data,
          id,
          metadata: data.metadata ?? null,
        })
        .returning();
      if (!row) throw new Error("Insert verification returned no row");
      return mapVerification(row);
    },

    async findVerificationsByVendorId(vendorId: VendorId): Promise<Verification[]> {
      const rows = await executor
        .select()
        .from(verifications)
        .where(eq(verifications.vendorId, vendorId));
      return rows.map(mapVerification);
    },

    async findVerificationById(id: VerificationId): Promise<Verification | null> {
      const [row] = await executor
        .select()
        .from(verifications)
        .where(eq(verifications.id, id))
        .limit(1);
      return row ? mapVerification(row) : null;
    },

    async updateVerificationState(
      id: VerificationId,
      state: "unverified" | "pending" | "verified" | "rejected" | "expired",
      objectKey?: string,
    ): Promise<Verification> {
      const updates: Partial<typeof verifications.$inferInsert> & { updatedAt: Date } = {
        state,
        updatedAt: new Date(),
      };
      if (objectKey !== undefined) {
        updates.objectKey = objectKey;
      }
      const [row] = await executor
        .update(verifications)
        .set(updates)
        .where(eq(verifications.id, id))
        .returning();
      if (!row) throw new Error("updateVerificationState returned no row");
      return mapVerification(row);
    },

    async updateVendorVerificationStatus(
      vendorId: VendorId,
      status: "unverified" | "pending" | "verified" | "rejected",
    ): Promise<VendorProfile> {
      const [row] = await executor
        .update(vendorProfiles)
        .set({ verificationStatus: status, updatedAt: new Date() })
        .where(eq(vendorProfiles.id, vendorId))
        .returning();
      if (!row) throw new Error("updateVendorVerificationStatus returned no row");
      return mapVendorProfile(row);
    },

    async updateVerificationMetadata(
      id: VerificationId,
      data: { expiresOn: Date | null; metadata: VerificationMetadata | null },
    ): Promise<Verification> {
      const [row] = await executor
        .update(verifications)
        .set({ expiresOn: data.expiresOn, metadata: data.metadata, updatedAt: new Date() })
        .where(eq(verifications.id, id))
        .returning();
      if (!row) throw new Error("updateVerificationMetadata returned no row");
      return mapVerification(row);
    },

    // ── Safeguarding reports (append-only) ──────────────────────────────────

    async findAllVerificationsForAdmin(filter?: {
      state?: "unverified" | "pending" | "verified" | "rejected" | "expired";
    }): Promise<Array<Verification & { businessName: string; vendorSlug: string }>> {
      const rows = await executor
        .select({
          id: verifications.id,
          vendorId: verifications.vendorId,
          kind: verifications.kind,
          state: verifications.state,
          objectKey: verifications.objectKey,
          expiresOn: verifications.expiresOn,
          metadata: verifications.metadata,
          createdAt: verifications.createdAt,
          updatedAt: verifications.updatedAt,
          businessName: vendorProfiles.businessName,
          vendorSlug: vendorProfiles.slug,
        })
        .from(verifications)
        .innerJoin(vendorProfiles, eq(vendorProfiles.id, verifications.vendorId))
        .where(filter?.state ? eq(verifications.state, filter.state) : undefined)
        .orderBy(verifications.createdAt)
        .limit(200);

      return rows.map((r) => ({
        ...mapVerification(r),
        businessName: r.businessName,
        vendorSlug: r.vendorSlug,
      }));
    },
    async insertSafeguardingReport(
      data: Omit<NewSafeguardingReportRow, "id">,
    ): Promise<SafeguardingReport> {
      const id = newUlid();
      const [row] = await executor
        .insert(safeguardingReports)
        .values({ ...data, id })
        .returning();
      if (!row) throw new Error("Insert safeguarding report returned no row");
      return mapSafeguardingReport(row);
    },

    async findSafeguardingReportsByBookingId(bookingId: BookingId): Promise<SafeguardingReport[]> {
      const rows = await executor
        .select()
        .from(safeguardingReports)
        .where(eq(safeguardingReports.bookingId, bookingId));
      return rows.map(mapSafeguardingReport);
    },

    // ── U21: Enhanced tier ──────────────────────────────────────────────────

    async updateSafeguardingPolicyAccepted(
      vendorId: VendorId,
      acceptedAt: Date,
    ): Promise<VendorProfile> {
      const [row] = await executor
        .update(vendorProfiles)
        .set({ safeguardingPolicyAcceptedAt: acceptedAt, updatedAt: new Date() })
        .where(eq(vendorProfiles.id, vendorId))
        .returning();
      if (!row) throw new Error("updateSafeguardingPolicyAccepted returned no row");
      return mapVendorProfile(row);
    },

    async findAllSafeguardingReports(filter?: {
      state?: "open" | "under_review" | "resolved" | "closed";
    }): Promise<SafeguardingReport[]> {
      const rows = await executor
        .select()
        .from(safeguardingReports)
        .where(filter?.state ? eq(safeguardingReports.state, filter.state) : undefined)
        .orderBy(safeguardingReports.createdAt)
        .limit(200);
      return rows.map(mapSafeguardingReport);
    },

    async updateSafeguardingReportState(
      id: SafeguardingReportId,
      state: "under_review" | "resolved" | "closed",
    ): Promise<SafeguardingReport> {
      // Append-only: only the state column may be updated, never the description.
      const [row] = await executor
        .update(safeguardingReports)
        .set({ state })
        .where(eq(safeguardingReports.id, id))
        .returning();
      if (!row) throw new Error("updateSafeguardingReportState returned no row");
      return mapSafeguardingReport(row);
    },

    // ── U34: Vendor invitations ──────────────────────────────────────────────

    async findVendorInvitationByToken(token: string): Promise<{
      id: string;
      token: string;
      status: "pending" | "claimed" | "onboarded";
      expiresAt: Date;
      claimedVendorId: string | null;
    } | null> {
      const [row] = await executor
        .select({
          id: vendorInvitations.id,
          token: vendorInvitations.token,
          status: vendorInvitations.status,
          expiresAt: vendorInvitations.expiresAt,
          claimedVendorId: vendorInvitations.claimedVendorId,
        })
        .from(vendorInvitations)
        .where(eq(vendorInvitations.token, token))
        .limit(1);
      if (!row) return null;
      return {
        id: row.id,
        token: row.token,
        status: row.status,
        expiresAt: row.expiresAt,
        claimedVendorId: row.claimedVendorId ?? null,
      };
    },

    async markVendorInvitationClaimed(invitationId: string): Promise<boolean> {
      const rows = await executor
        .update(vendorInvitations)
        .set({
          status: "claimed",
        })
        .where(
          and(
            eq(vendorInvitations.id, invitationId),
            eq(vendorInvitations.status, "pending"),
            gt(vendorInvitations.expiresAt, new Date()),
          ),
        )
        .returning({ id: vendorInvitations.id });
      return rows.length > 0;
    },

    async claimVendorInvitation(
      invitationId: string,
      vendorProfileId: string,
    ): Promise<boolean> {
      const rows = await executor
        .update(vendorInvitations)
        .set({
          status: "onboarded",
          claimedVendorId: vendorProfileId,
        })
        .where(
          and(
            eq(vendorInvitations.id, invitationId),
            or(
              eq(vendorInvitations.status, "pending"),
              and(
                eq(vendorInvitations.status, "claimed"),
                isNull(vendorInvitations.claimedVendorId),
              ),
            ),
            gt(vendorInvitations.expiresAt, new Date()),
          ),
        )
        .returning({ id: vendorInvitations.id });
      return rows.length > 0;
    },

    async createSellerApprovalRequest(userId: string, businessName: string): Promise<void> {
      const id = newUlid();
      await executor.insert(vendorInvitations).values({
        id,
        token: `approval:${id}`,
        note: `Seller approval request: ${businessName}`,
        adminId: userId,
        status: "pending",
        claimedVendorId: null,
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        createdAt: new Date(),
      });
    },

    // ── U35: Admin RBAC & Gmail-only admin invitations ───────────────────────

    async grantSuperAdminByEmail(email: string): Promise<User | null> {
      const existing = await this.findUserByEmail(email);
      if (!existing || existing.status !== "active") return null;
      if (existing.adminRoles.includes("super_admin") && existing.isAdmin) {
        return existing;
      }
      const nextRoles: AdminRole[] = existing.adminRoles.includes("super_admin")
        ? existing.adminRoles
        : ["super_admin", ...existing.adminRoles];
      const [updated] = await executor
        .update(users)
        .set({
          isAdmin: true,
          adminRoles: nextRoles,
          updatedAt: new Date(),
        })
        .where(eq(users.id, existing.id))
        .returning();
      return updated ? mapUser(updated) : null;
    },

    async findAdminInvitationByToken(token: string): Promise<{
      id: string;
      token: string;
      email: string;
      adminRoles: AdminRole[];
      invitedBy: string;
      status: "pending" | "accepted" | "revoked";
      expiresAt: Date;
    } | null> {
      const [row] = await executor
        .select({
          id: adminInvitations.id,
          token: adminInvitations.token,
          email: adminInvitations.email,
          adminRoles: adminInvitations.adminRoles,
          invitedBy: adminInvitations.invitedBy,
          status: adminInvitations.status,
          expiresAt: adminInvitations.expiresAt,
        })
        .from(adminInvitations)
        .where(eq(adminInvitations.token, token))
        .limit(1);
      if (!row) return null;
      return {
        id: row.id,
        token: row.token,
        email: row.email,
        adminRoles: parseAdminRoles(row.adminRoles),
        invitedBy: row.invitedBy,
        status: row.status,
        expiresAt: row.expiresAt,
      };
    },

    async acceptAdminInvitation(input: {
      invitationId: string;
      userId: UserId;
      adminRoles: AdminRole[];
    }): Promise<AdminRole[] | null> {
      return executor.transaction(async (tx) => {
        const claimed = await tx
          .update(adminInvitations)
          .set({
            status: "accepted",
            acceptedByUserId: input.userId,
            acceptedAt: new Date(),
          })
          .where(
            and(
              eq(adminInvitations.id, input.invitationId),
              eq(adminInvitations.status, "pending"),
              gt(adminInvitations.expiresAt, new Date()),
            ),
          )
          .returning({ id: adminInvitations.id });

        if (claimed.length === 0) return null;

        const [userRow] = await tx
          .select({ adminRoles: users.adminRoles })
          .from(users)
          .where(eq(users.id, input.userId))
          .limit(1);

        const existingRoles = parseAdminRoles(userRow?.adminRoles);
        const merged = Array.from(new Set<AdminRole>([...existingRoles, ...input.adminRoles]));

        await tx
          .update(users)
          .set({
            isAdmin: merged.length > 0,
            adminRoles: merged,
            updatedAt: new Date(),
          })
          .where(eq(users.id, input.userId));

        return merged;
      });
    },

    async hasVendorProfileMedia(
      vendorId: VendorId,
      role: "vendor" | "seller",
    ): Promise<boolean> {
      const [row] = await executor
        .select({
          galleryImages: vendorProfiles.galleryImages,
          sellerStorefront: vendorProfiles.sellerStorefront,
        })
        .from(vendorProfiles)
        .where(eq(vendorProfiles.id, vendorId))
        .limit(1);

      if (!row) return false;
      const hasGallery = Array.isArray(row.galleryImages) && row.galleryImages.length > 0;
      if (role !== "seller") {
        return hasGallery;
      }

      const storefront = SellerStorefrontSchema.safeParse(row.sellerStorefront);
      const hasBanner = storefront.success && storefront.data.bannerImages.length > 0;
      return hasBanner || hasGallery;
    },
  };
}

export type IdentityRepository = ReturnType<typeof createIdentityRepository>;
