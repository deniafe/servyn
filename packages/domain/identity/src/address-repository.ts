import "server-only";
import { and, eq } from "drizzle-orm";
import type { DbExecutor } from "@servyn/db";
import { addresses, type AddressRow, type NewAddressRow } from "@servyn/db";
import { newUlid, type UserId } from "@servyn/core";
import type { AddressDto } from "@servyn/shared";

function mapAddressRow(row: AddressRow): AddressDto {
  return {
    id: row.id,
    fullName: row.fullName,
    line1: row.line1,
    line2: row.line2 ?? undefined,
    city: row.city,
    postcode: row.postcode,
    country: row.country,
    phone: row.phone ?? undefined,
    isDefault: row.isDefault,
    createdAt: row.createdAt.toISOString(),
  };
}

export function createAddressRepository(executor: DbExecutor) {
  return {
    async insertAddress(
      data: Omit<NewAddressRow, "id">,
    ): Promise<AddressDto> {
      const id = newUlid();
      const [row] = await executor
        .insert(addresses)
        .values({ ...data, id })
        .returning();
      if (!row) throw new Error("Insert address returned no row");
      return mapAddressRow(row);
    },

    async findAddressesByUserId(userId: UserId): Promise<AddressDto[]> {
      const rows = await executor
        .select()
        .from(addresses)
        .where(eq(addresses.userId, userId));
      return rows.map(mapAddressRow);
    },

    async findAddressById(id: string, userId: UserId): Promise<AddressDto | null> {
      const [row] = await executor
        .select()
        .from(addresses)
        .where(and(eq(addresses.id, id), eq(addresses.userId, userId)))
        .limit(1);
      return row ? mapAddressRow(row) : null;
    },

    async setDefaultAddress(id: string, userId: UserId): Promise<void> {
      // Clear existing defaults for this user, then set the new one
      await executor
        .update(addresses)
        .set({ isDefault: false })
        .where(eq(addresses.userId, userId));
      await executor
        .update(addresses)
        .set({ isDefault: true })
        .where(and(eq(addresses.id, id), eq(addresses.userId, userId)));
    },

    async deleteAddress(id: string, userId: UserId): Promise<void> {
      await executor
        .delete(addresses)
        .where(and(eq(addresses.id, id), eq(addresses.userId, userId)));
    },
  };
}

export type AddressRepository = ReturnType<typeof createAddressRepository>;
