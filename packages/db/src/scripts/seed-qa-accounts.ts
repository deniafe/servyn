import * as fs from "node:fs";
import * as path from "node:path";
import { eq, sql } from "drizzle-orm";
import { newUlid } from "@servyn/core";
import { closeDb, customerProfiles, feeWaivers, getDb, users, vendorProfiles, verifications } from "../index";

for (const envFile of [".env", ".env.local"]) {
  const fullPath = path.resolve(process.cwd(), envFile);
  if (fs.existsSync(fullPath)) {
    process.loadEnvFile(fullPath);
  }
}

type AdminRole = "super_admin" | "support" | "trust_ops" | "social_growth" | "finance";

interface QaAccountSpec {
  key: string;
  label: string;
  email: string;
  displayName: string;
  isAdmin: boolean;
  adminRoles: AdminRole[];
  vendorProfile?: {
    businessName: string;
    slug: string;
    description: string;
    isSeller: boolean;
    sellerStorefront?: {
      tagline: string;
      returnsPolicy: string;
      dispatchDays: number;
      bannerCaption: string;
    };
  };
}

const QA_PASSWORD = process.env["QA_TEST_PASSWORD"] ?? "ServynQA#2026!";

const QA_ACCOUNTS: QaAccountSpec[] = [
  {
    key: "customer1",
    label: "Customer 1 (Amara)",
    email: "qa.customer+clerk_test@example.com",
    displayName: "Amara Okafor",
    isAdmin: false,
    adminRoles: [],
  },
  {
    key: "customer2",
    label: "Customer 2 (Kwame)",
    email: "qa.customer2+clerk_test@example.com",
    displayName: "Kwame Mensah",
    isAdmin: false,
    adminRoles: [],
  },
  {
    key: "vendor",
    label: "Service Vendor (Nadia)",
    email: "qa.vendor+clerk_test@example.com",
    displayName: "Nadia Boateng",
    isAdmin: false,
    adminRoles: [],
    vendorProfile: {
      businessName: "Nadia Hair & Childcare Studio",
      slug: "nadia-hair-childcare-qa",
      description:
        "Verified Manchester specialist offering Afro-Caribbean hair braiding and trusted local childcare.",
      isSeller: false,
    },
  },
  {
    key: "seller",
    label: "Product Seller (Tunde)",
    email: "qa.seller+clerk_test@example.com",
    displayName: "Tunde Adeyemi",
    isAdmin: false,
    adminRoles: [],
    vendorProfile: {
      businessName: "Tunde's Lagos Pantry & Craft",
      slug: "tunde-lagos-pantry-qa",
      description:
        "Authentic African pantry staples, shea skincare, and Ankara textiles shipped from Manchester across the UK.",
      isSeller: true,
      sellerStorefront: {
        tagline: "Fresh West African pantry staples & handmade craft",
        returnsPolicy: "14-day returns on unopened items in original packaging.",
        dispatchDays: 2,
        bannerCaption: "Dispatched from Manchester within 2 working days",
      },
    },
  },
  {
    key: "super_admin",
    label: "Super Admin (Tariq)",
    email: "qa.superadmin+clerk_test@gmail.com",
    displayName: "Tariq Hassan",
    isAdmin: true,
    adminRoles: ["super_admin"],
  },
  {
    key: "support_admin",
    label: "Support Admin (Sadia)",
    email: "qa.supportadmin+clerk_test@gmail.com",
    displayName: "Sadia Patel",
    isAdmin: true,
    adminRoles: ["support"],
  },
];

interface ClerkUser {
  id: string;
}

async function ensureClerkUser(
  secretKey: string,
  email: string,
  displayName: string,
  password: string,
): Promise<{ clerkUserId: string; status: "created" | "updated" }> {
  const headers = {
    Authorization: `Bearer ${secretKey}`,
    "Content-Type": "application/json",
  };

  const searchUrl = `https://api.clerk.com/v1/users?email_address=${encodeURIComponent(email)}`;
  const searchRes = await fetch(searchUrl, { headers });
  if (!searchRes.ok) {
    const body = await searchRes.text();
    throw new Error(`Clerk lookup failed for ${email} (${searchRes.status}): ${body}`);
  }

  const existing = (await searchRes.json()) as ClerkUser[];
  const [firstName, ...rest] = displayName.split(" ");
  const lastName = rest.join(" ") || "QA";

  if (Array.isArray(existing) && existing.length > 0 && existing[0]) {
    const clerkUserId = existing[0].id;
    const patchRes = await fetch(`https://api.clerk.com/v1/users/${clerkUserId}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({
        first_name: firstName,
        last_name: lastName,
        password,
        skip_password_checks: true,
      }),
    });
    if (!patchRes.ok) {
      const body = await patchRes.text();
      throw new Error(`Clerk password update failed for ${email} (${patchRes.status}): ${body}`);
    }
    return { clerkUserId, status: "updated" };
  }

  const createRes = await fetch("https://api.clerk.com/v1/users", {
    method: "POST",
    headers,
    body: JSON.stringify({
      email_address: [email],
      first_name: firstName,
      last_name: lastName,
      password,
      skip_password_checks: true,
      skip_password_requirement: false,
    }),
  });
  if (!createRes.ok) {
    const body = await createRes.text();
    throw new Error(`Clerk user creation failed for ${email} (${createRes.status}): ${body}`);
  }
  const created = (await createRes.json()) as ClerkUser;
  return { clerkUserId: created.id, status: "created" };
}

async function upsertDbAccount(spec: QaAccountSpec, clerkUserId: string) {
  const db = getDb();
  const normalizedEmail = spec.email.trim().toLowerCase();

  const [existingUser] = await db
    .select()
    .from(users)
    .where(
      sql`LOWER(${users.email}) = ${normalizedEmail} OR ${users.clerkUserId} = ${clerkUserId}`,
    )
    .limit(1);

  const userId = existingUser?.id ?? newUlid();
  const now = new Date();

  if (existingUser) {
    await db
      .update(users)
      .set({
        clerkUserId,
        email: normalizedEmail,
        status: "active",
        isAdmin: spec.isAdmin,
        adminRoles: spec.adminRoles,
        updatedAt: now,
      })
      .where(sql`${users.id} = ${existingUser.id}`);
  } else {
    await db.insert(users).values({
      id: userId,
      clerkUserId,
      email: normalizedEmail,
      status: "active",
      isAdmin: spec.isAdmin,
      adminRoles: spec.adminRoles,
      createdAt: now,
      updatedAt: now,
    });
  }

  const [existingCustomer] = await db
    .select()
    .from(customerProfiles)
    .where(sql`${customerProfiles.userId} = ${userId}`)
    .limit(1);

  if (existingCustomer) {
    await db
      .update(customerProfiles)
      .set({
        displayName: spec.displayName,
        ageConfirmedAt: existingCustomer.ageConfirmedAt ?? now,
        updatedAt: now,
      })
      .where(sql`${customerProfiles.id} = ${existingCustomer.id}`);
  } else {
    await db.insert(customerProfiles).values({
      id: newUlid(),
      userId,
      displayName: spec.displayName,
      ageConfirmedAt: now,
      marketingOptIn: false,
      createdAt: now,
      updatedAt: now,
    });
  }

  if (spec.vendorProfile) {
    const vp = spec.vendorProfile;
    const [existingVendor] = await db
      .select()
      .from(vendorProfiles)
      .where(sql`${vendorProfiles.userId} = ${userId} OR ${vendorProfiles.slug} = ${vp.slug}`)
      .limit(1);

    let vendorProfileId = existingVendor?.id;
    if (existingVendor) {
      await db
        .update(vendorProfiles)
        .set({
          userId,
          businessName: vp.businessName,
          description: vp.description,
          isSeller: vp.isSeller,
          verificationStatus: "verified",
          bookingModel: "instant",
          ...(vp.sellerStorefront ? { sellerStorefront: vp.sellerStorefront } : {}),
          updatedAt: now,
        })
        .where(sql`${vendorProfiles.id} = ${existingVendor.id}`);
    } else {
      vendorProfileId = newUlid();
      await db.insert(vendorProfiles).values({
        id: vendorProfileId,
        userId,
        businessName: vp.businessName,
        slug: vp.slug,
        description: vp.description,
        isSeller: vp.isSeller,
        verificationStatus: "verified",
        bookingModel: "instant",
        ...(vp.sellerStorefront ? { sellerStorefront: vp.sellerStorefront } : {}),
        createdAt: now,
        updatedAt: now,
      });
    }

    if (vp.slug === "nadia-hair-childcare-qa" && vendorProfileId) {
      const existingVerifs = await db
        .select({ kind: verifications.kind })
        .from(verifications)
        .where(eq(verifications.vendorId, vendorProfileId));
      const existingKinds = new Set(existingVerifs.map((v) => v.kind));
      const requiredKinds = [
        "identity",
        "business",
        "dbs",
        "qualification",
        "reference",
        "insurance",
      ] as const;
      for (const kind of requiredKinds) {
        if (!existingKinds.has(kind)) {
          await db.insert(verifications).values({
            id: newUlid(),
            vendorId: vendorProfileId,
            kind,
            state: "verified",
            objectKey: `qa/verifications/${vendorProfileId}/${kind}.pdf`,
            expiresOn: new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000),
            createdAt: now,
            updatedAt: now,
          });
        }
      }

      const [existingWaiver] = await db
        .select({ id: feeWaivers.id })
        .from(feeWaivers)
        .where(sql`${feeWaivers.vendorId} = ${vendorProfileId} AND ${feeWaivers.kind} = 'early_adopter'`)
        .limit(1);
      if (!existingWaiver) {
        await db.insert(feeWaivers).values({
          id: newUlid(),
          vendorId: vendorProfileId,
          kind: "early_adopter",
          feeOverrideBps: 0,
          startsOn: new Date("2025-01-01T00:00:00.000Z"),
          endsOn: null,
          createdAt: now,
        });
      }
    }
  }
}

async function main() {
  const clerkSecret = process.env["CLERK_SECRET_KEY"]?.trim();
  if (!clerkSecret) {
    process.stderr.write("Missing CLERK_SECRET_KEY in environment / .env.local.\n");
    process.exit(1);
  }
  if (!process.env["DATABASE_URL"]?.trim()) {
    process.stderr.write("Missing DATABASE_URL in environment / .env.local.\n");
    process.exit(1);
  }

  const results: Array<{ label: string; email: string; clerkStatus: string; dbStatus: string }> = [];

  for (const spec of QA_ACCOUNTS) {
    const { clerkUserId, status } = await ensureClerkUser(
      clerkSecret,
      spec.email,
      spec.displayName,
      QA_PASSWORD,
    );
    await upsertDbAccount(spec, clerkUserId);
    results.push({
      label: spec.label,
      email: spec.email,
      clerkStatus: status,
      dbStatus: "synced",
    });
  }

  process.stdout.write("\nQA test accounts provisioned:\n");
  for (const r of results) {
    process.stdout.write(
      `  - ${r.label.padEnd(26)} | ${r.email.padEnd(28)} | Clerk: ${r.clerkStatus} | DB: ${r.dbStatus}\n`,
    );
  }
  process.stdout.write("\nAll accounts are ready for email + password sign-in.\n");
  await closeDb();
  process.exit(0);
}

main().catch(async (err) => {
  process.stderr.write(
    `Error seeding QA accounts: ${err instanceof Error ? err.message : String(err)}\n`,
  );
  await closeDb().catch(() => undefined);
  process.exit(1);
});
