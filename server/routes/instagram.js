
const express = require("express");
const axios = require("axios");

const router = express.Router();

require("dotenv").config();

router.post("/reels", async (req, res) => {
  try {
    const instagramId = process.env.INSTAGRAM_BUSINESS_ID;

    const response = await axios.get(
      `https://graph.facebook.com/v25.0/${instagramId}/media`,
      {
        params: {
          fields:
            "id,caption,media_type,media_product_type,media_url,thumbnail_url,permalink,timestamp",
          limit: 50,
          access_token: process.env.INSTAGRAM_ACCESS_TOKEN,
        },
      }
    );

    const reels = (response.data.data || []).filter(
      (item) =>
        item.media_type === "VIDEO" &&
        item.media_product_type === "REELS"
    );

    return res.json({
      success: true,
      totalReels: reels.length,
      reels,
    });
  } catch (error) {
    console.error(
      "Instagram Reels Error:",
      error.response?.data || error.message
    );

    return res.status(400).json({
      success: false,
      error: error.response?.data || error.message,
    });
  }
});

module.exports = router;
