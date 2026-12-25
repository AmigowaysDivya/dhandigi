const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding Chit Order Prefix...");

  await prisma.amigoChitOrderPrefix.upsert({
    where: {
      title: "chit_order",
    },

    update: {
      prefix: "CHIT",
      startingNumber: 1001,
    },

    create: {
      title: "chit_order",
      prefix: "CHIT",
      startingNumber: 1001,
    },
  });

  console.log("Chit Order Prefix seeded successfully.");
}

main()
  .catch((error) => {
    console.error("Seed error:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });