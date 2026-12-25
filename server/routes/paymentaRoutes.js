const express = require("express");
const router  = express.Router();
const prisma  = require("../prisma");
const crypto  = require("crypto");
const axios   = require("axios");
const { requireAppUserAuth } = require("../middleware/mobappAuth");
const { createUserActivity } = require("../utils/userActivity");
const { sendNotification } = require("../utils/otpService2");
const {
  StandardCheckoutClient,
  Env,
  CreateSdkOrderRequest,
} = require("@phonepe-pg/pg-sdk-node");

const BASE = process.env.CCAVENUE_BASE_URL || "https://www.dhandigigold.com";


module.exports = router;