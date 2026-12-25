const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();

async function main() {
  try {
    // Upsert spin settings with ID 1
    const spinSettings = await prisma.amigoSpinSettings.upsert({
      where: { id: 1 },
      update: {},
      create: {
        id: 1,
        enabled: "YES",
        values: [10, 20, 50, 75, 100, 175, 200],
        maximumOptions: [10, 20, 50, 75],
        spinCount: 1,
        walletSavingMethod: "IMMEDIATELY",
        walletSavingAmount: null,
        walletSavingWeight: null,
      },
    });

    console.log("✅ Spin settings seeded successfully:", spinSettings);
  } catch (error) {
    console.error("❌ Error seeding spin settings:", error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();
