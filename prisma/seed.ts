import { PrismaClient, Category } from "@prisma/client";

const prisma = new PrismaClient();

interface ProductSeed {
  name: string;
  category: Category;
  ourPrice: string;
  defaultPrice: string;
  isKit?: boolean;
  kitDiscount?: string;
}

const products: ProductSeed[] = [
  // GENERAL
  { name: "Glass Bottle", category: "GENERAL", ourPrice: "0.40", defaultPrice: "0.50" },
  { name: "Lock", category: "GENERAL", ourPrice: "1.75", defaultPrice: "2.00" },
  { name: "Horseshoe", category: "GENERAL", ourPrice: "1.75", defaultPrice: "2.00" },

  // TOOLS
  { name: "Shovel", category: "TOOLS", ourPrice: "1.75", defaultPrice: "2.00" },
  { name: "Garden Hoe", category: "TOOLS", ourPrice: "1.75", defaultPrice: "2.00" },
  { name: "Pickaxe", category: "TOOLS", ourPrice: "1.75", defaultPrice: "2.00" },
  { name: "Hatchet", category: "TOOLS", ourPrice: "1.75", defaultPrice: "2.00" },
  { name: "Handcuffs", category: "TOOLS", ourPrice: "1.75", defaultPrice: "2.00" },
  { name: "Iron Hammer", category: "TOOLS", ourPrice: "1.75", defaultPrice: "2.00" },
  { name: "Bucket", category: "TOOLS", ourPrice: "1.75", defaultPrice: "2.00" },
  { name: "Tongs", category: "TOOLS", ourPrice: "1.75", defaultPrice: "2.00" },
  { name: "Hoofhook", category: "TOOLS", ourPrice: "1.75", defaultPrice: "2.00" },
  { name: "Lockpick", category: "TOOLS", ourPrice: "1.75", defaultPrice: "2.00" },
  { name: "Copper Still", category: "TOOLS", ourPrice: "17.00", defaultPrice: "20.00" },

  // HARDWARE
  { name: "Nails", category: "HARDWARE", ourPrice: "0.80", defaultPrice: "1.00" },
  { name: "Rivets", category: "HARDWARE", ourPrice: "0.04", defaultPrice: "0.05" },
  { name: "Bolts", category: "HARDWARE", ourPrice: "0.40", defaultPrice: "0.50" },
  { name: "Nuts", category: "HARDWARE", ourPrice: "0.40", defaultPrice: "0.50" },
  { name: "Horseshoe Nail", category: "HARDWARE", ourPrice: "1.75", defaultPrice: "2.00" },
  { name: "Chain Link", category: "HARDWARE", ourPrice: "1.75", defaultPrice: "2.00" },
  { name: "Copper Pipe", category: "HARDWARE", ourPrice: "1.75", defaultPrice: "2.00" },

  // GUNSMITH
  { name: "Shell Casing", category: "GUNSMITH", ourPrice: "0.60", defaultPrice: "0.75" },
  { name: "Revolver Barrel", category: "GUNSMITH", ourPrice: "1.75", defaultPrice: "2.00" },
  { name: "Revolver Cylinder", category: "GUNSMITH", ourPrice: "1.75", defaultPrice: "2.00" },
  { name: "Revolver Handle", category: "GUNSMITH", ourPrice: "1.75", defaultPrice: "2.00" },
  { name: "Pistol Barrel", category: "GUNSMITH", ourPrice: "1.75", defaultPrice: "2.00" },
  { name: "Pistol Receiver", category: "GUNSMITH", ourPrice: "1.75", defaultPrice: "2.00" },
  { name: "Repeater Barrel", category: "GUNSMITH", ourPrice: "1.75", defaultPrice: "2.00" },
  { name: "Repeater Receiver", category: "GUNSMITH", ourPrice: "1.75", defaultPrice: "2.00" },
  { name: "Rifle Barrel", category: "GUNSMITH", ourPrice: "1.75", defaultPrice: "2.00" },
  { name: "Rifle Receiver", category: "GUNSMITH", ourPrice: "1.75", defaultPrice: "2.00" },
  { name: "Shotgun Barrel", category: "GUNSMITH", ourPrice: "1.75", defaultPrice: "2.00" },

  // KITS (prices already include the 10% bundle discount — do NOT apply again at order time)
  { name: "Revolver Kit", category: "KITS", ourPrice: "4.75", defaultPrice: "5.40", isKit: true, kitDiscount: "0.10" },
  { name: "Pistol Kit", category: "KITS", ourPrice: "3.15", defaultPrice: "3.60", isKit: true, kitDiscount: "0.10" },
  { name: "Repeater Kit", category: "KITS", ourPrice: "3.15", defaultPrice: "3.60", isKit: true, kitDiscount: "0.10" },
  { name: "Rifle Kit", category: "KITS", ourPrice: "3.15", defaultPrice: "3.60", isKit: true, kitDiscount: "0.10" },
  { name: "Shotgun Kit", category: "KITS", ourPrice: "1.60", defaultPrice: "1.80", isKit: true, kitDiscount: "0.10" },

  // METAL_BARS
  { name: "Brass Bar", category: "METAL_BARS", ourPrice: "0.80", defaultPrice: "1.00" },
  { name: "Zinc Bar", category: "METAL_BARS", ourPrice: "0.80", defaultPrice: "1.00" },
  { name: "Iron Bar", category: "METAL_BARS", ourPrice: "0.80", defaultPrice: "1.00" },
  { name: "Steel Bar", category: "METAL_BARS", ourPrice: "0.80", defaultPrice: "1.00" },
  { name: "Copper Bar", category: "METAL_BARS", ourPrice: "0.80", defaultPrice: "1.00" },
  { name: "Silver Bar", category: "METAL_BARS", ourPrice: "45.00", defaultPrice: "50.00" },
  { name: "Gold Bar", category: "METAL_BARS", ourPrice: "90.00", defaultPrice: "100.00" },
  { name: "Shiny Bar", category: "METAL_BARS", ourPrice: "90.00", defaultPrice: "100.00" },
];

async function seedProducts() {
  console.log("Seeding products...");

  for (const product of products) {
    const existing = await prisma.product.findFirst({
      where: { name: product.name, category: product.category },
    });

    if (existing) {
      console.log(`Skipping existing: ${product.name}`);
      continue;
    }

    const created = await prisma.product.create({
      data: {
        name: product.name,
        category: product.category,
        ourPrice: product.ourPrice,
        defaultPrice: product.defaultPrice,
        isKit: product.isKit ?? false,
        kitDiscount: product.kitDiscount ?? "0.10",
        isActive: true,
        inventory: {
          create: {
            quantity: 0,
            lowStock: 5,
          },
        },
      },
    });
    console.log(`Seeded: ${created.name}`);
  }

  console.log(`\nSeed complete. ${products.length} products processed.`);
}

import bcryptjs from "bcryptjs";

async function seedAdmin() {
  console.log("Seeding default admin...");
  const adminEmail = "admin@blacksmith.com";
  
  const existingAdmin = await prisma.user.findUnique({
    where: { email: adminEmail },
  });

  if (!existingAdmin) {
    const passwordHash = await bcryptjs.hash("admin123", 10);
    await prisma.user.create({
      data: {
        name: "Admin",
        email: adminEmail,
        passwordHash,
        role: "ADMIN",
      },
    });
    console.log(`Created default admin user: ${adminEmail} / admin123`);
  } else {
    console.log("Default admin user already exists. Skipping.");
  }
}

async function main() {
  await seedAdmin();
  await seedProducts();
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
