const { sendGoldRateNotification } = require("../utils/goldRateNotification");

const mockResult = {
  rates: {
    "24kt_save_gold": 12500,
    "22kt_save_gold": 11450,
    "18kt_save_gold": 9375,
    pure_save_silver: 150,
    sterling_save_silver: 140,
  },
};

async function testTemplates() {
  try {
    console.log("\n========== FIRST NOTIFICATION ==========");

    const first = await sendGoldRateNotification(mockResult, "09:00", true);

    console.log("First notification result:", first);

    console.log("\n========== SECOND NOTIFICATION ==========");

    const second = await sendGoldRateNotification(mockResult, "13:00", false);

    console.log("Second notification result:", second);
  } catch (error) {
    console.error("Testing error:", error);
  }
}

testTemplates();
