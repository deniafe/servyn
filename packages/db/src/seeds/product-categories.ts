import { sql } from "drizzle-orm";
import { getDb, closeDb } from "../client";
import { categories } from "../schema/catalog";

const PRODUCT_CATEGORIES = [
  {
    id: "cat_seed_19",
    parentId: "cat_seed_18",
    slug: "food-pantry",
    name: "Food & Pantry",
    kind: "product" as const,
    trustTier: "standard" as const,
    description:
      "African and Afro-Caribbean food staples, grains, spices, sauces and drinks.",
    tint: "sage",
    icon: "shopping-basket",
    sortOrder: 1,
    active: true,
  },
  {
    id: "cat_seed_20",
    parentId: "cat_seed_18",
    slug: "beauty-care",
    name: "Beauty & Care",
    kind: "product" as const,
    trustTier: "standard" as const,
    description:
      "Shea butter, black soap, hair care and skincare rooted in African traditions.",
    tint: "blush",
    icon: "sparkles",
    sortOrder: 2,
    active: true,
  },
  {
    id: "cat_seed_21",
    parentId: "cat_seed_18",
    slug: "fashion-textiles",
    name: "Fashion & Textiles",
    kind: "product" as const,
    trustTier: "standard" as const,
    description:
      "Ankara, kente, lace and other fabrics, plus ready-to-wear fashion and accessories.",
    tint: "lav",
    icon: "shirt",
    sortOrder: 3,
    active: true,
  },
  {
    id: "cat_seed_22",
    parentId: "cat_seed_18",
    slug: "home-living",
    name: "Home & Living",
    kind: "product" as const,
    trustTier: "standard" as const,
    description: "Homeware, art, textiles and decor for an African-inspired home.",
    tint: "mint",
    icon: "home",
    sortOrder: 4,
    active: true,
  },
  {
    id: "cat_seed_23",
    parentId: "cat_seed_18",
    slug: "arts-crafts",
    name: "Arts & Crafts",
    kind: "product" as const,
    trustTier: "standard" as const,
    description: "Handmade crafts, beads, carvings, art and culturally made goods.",
    tint: "rose",
    icon: "palette",
    sortOrder: 5,
    active: true,
  },
];

async function main() {
  const db = getDb();
  for (const cat of PRODUCT_CATEGORIES) {
    await db
      .insert(categories)
      .values(cat)
      .onConflictDoUpdate({
        target: categories.slug,
        set: {
          name: sql`excluded.name`,
          description: sql`excluded.description`,
          tint: sql`excluded.tint`,
          icon: sql`excluded.icon`,
          sortOrder: sql`excluded.sort_order`,
          active: sql`excluded.active`,
        },
      });
  }
  await closeDb();
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
