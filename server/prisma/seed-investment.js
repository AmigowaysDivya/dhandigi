const prisma = require("../prisma");

const defaultSettings = [
  {
    type: "SAVE_GOLD",
    kycMandatory: 0,
    minimumAmount: 0,
    aadhaarMandatory: false,
    panMandatory: false,
    bankMandatory: false,
    allowedStates: [],
  },
  {
    type: "SELL_GOLD",
    kycMandatory: 0,
    minimumAmount: 0,
    aadhaarMandatory: false,
    panMandatory: false,
    bankMandatory: false,
    allowedStates: [],
  },
  {
    type: "BUY_GOLD",
    kycMandatory: 0,
    minimumAmount: 0,
    aadhaarMandatory: false,
    panMandatory: false,
    bankMandatory: false,
    allowedStates: [],
  },
  {
    type: "PAWN_BOOKING",
    kycMandatory: 0,
    minimumAmount: 0,
    aadhaarMandatory: false,
    panMandatory: false,
    bankMandatory: false,
    allowedStates: [],
  },
  {
    type: "OLD_GOLD_SELL",
    kycMandatory: 0,
    minimumAmount: 0,
    aadhaarMandatory: false,
    panMandatory: false,
    bankMandatory: false,
    allowedStates: [],
  },
  {
    type: "USER_KYC",
    kycMandatory: 0,
    minimumAmount: 0,
    aadhaarMandatory: false,
    panMandatory: false,
    bankMandatory: false,
    allowedStates: [],
  }
];

async function seedInvestmentRestrictionSettings() {
  try {
    for (const setting of defaultSettings) {
      await prisma.amigoKycSettings.upsert({
        where: {
          type: setting.type,
        },
        update: {},
        create: setting,
      });
    }

    console.log(
      "KYC settings seeded successfully."
    );
  } catch (error) {
    console.error(
      "Failed to seed KYC settings:",
      error
    );
  } finally {
    await prisma.$disconnect();
  }
}

seedInvestmentRestrictionSettings();