import { sql } from "drizzle-orm";
import { getDb, users } from "../index";
import { auditLog } from "../schema/admin";
import { newUlid } from "@servyn/core";

async function main() {
  const emailArg = process.argv[2]?.trim().toLowerCase();
  if (!emailArg || !emailArg.includes("@")) {
    process.stderr.write("Usage: pnpm admin:bootstrap <email>\n");
    process.exit(1);
  }

  const db = getDb();
  const [user] = await db
    .select()
    .from(users)
    .where(sql`LOWER(${users.email}) = ${emailArg}`)
    .limit(1);

  if (!user) {
    process.stderr.write(
      `No user found with email "${emailArg}". Sign up at /sign-up first so Clerk creates the user record, then re-run.\n`,
    );
    process.exit(1);
  }

  const nextRoles = user.adminRoles.includes("super_admin")
    ? user.adminRoles
    : (["super_admin", ...user.adminRoles] as typeof user.adminRoles);

  await db.transaction(async (tx) => {
    await tx
      .update(users)
      .set({
        isAdmin: true,
        adminRoles: nextRoles,
        updatedAt: new Date(),
      })
      .where(sql`${users.id} = ${user.id}`);

    await tx.insert(auditLog).values({
      id: newUlid(),
      actorId: user.id,
      action: "admin.bootstrap",
      resourceType: "user",
      resourceId: user.id,
      metadata: { email: user.email, adminRoles: nextRoles, source: "cli" },
      at: Date.now(),
    });
  });

  process.stdout.write(
    `Bootstrapped super_admin for ${user.email} (${user.id}) with roles: [${nextRoles.join(", ")}]\n`,
  );
  process.exit(0);
}

main().catch((err) => {
  process.stderr.write(`Error bootstrapping admin: ${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
});
