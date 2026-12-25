const crypto = require("crypto");

const workingKey = "32238107585851AD2243236C5258A2E1";
const merchantId = "4470494";
const accessCode = "AVVH96NI27AB50HVBA";

// Try all 3 key methods:

// Method 1 - hex to bytes
const key1 = Buffer.from(workingKey, "hex");

// Method 2 - MD5 hash raw bytes  
const key2 = crypto.createHash("md5").update(workingKey).digest();

// Method 3 - MD5 of hex string → hex → bytes
const key3 = Buffer.from(crypto.createHash("md5").update(workingKey).digest("hex"), "hex");

const plainText = `merchant_id=${merchantId}&order_id=TEST123&currency=INR&amount=1&redirect_url=https://www.dhandigigold.com&cancel_url=https://www.dhandigigold.com&language=EN`;

[key1, key2, key3].forEach((key, i) => {
  const iv     = Buffer.alloc(16, 0);
  const cipher = crypto.createCipheriv("aes-128-cbc", key, iv);
  let enc      = cipher.update(plainText, "utf8", "hex");
      enc     += cipher.final("hex");
  console.log(`Method ${i+1} enc:`, enc.substring(0, 40) + "...");
});