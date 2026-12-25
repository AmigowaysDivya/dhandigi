const crypto = require("crypto");

const workingKey = "660551E0C29AB29212083DCE01026BA5"; // replace this

function ccEncrypt(plainText, workingKey) {
  const key = crypto.createHash("md5").update(workingKey).digest();
  const iv  = Buffer.alloc(16, 0);
  const c   = crypto.createCipheriv("aes-128-cbc", key, iv);
  return c.update(plainText, "utf8", "hex") + c.final("hex");
}

const fakeResponse = [
  "order_id=SAVE17879125975269702",
  "tracking_id=TXN123456789",
  "bank_ref_no=BANK987654",
  "order_status=Success",
  "payment_mode=Credit Card",
  "amount=104.00",
  "merchant_param1=1",
  "merchant_param2=56",
].join("&");

console.log(ccEncrypt(fakeResponse, workingKey));