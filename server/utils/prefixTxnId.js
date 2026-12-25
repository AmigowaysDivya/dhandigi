// utils/prefixTxnId.js
//
// ONE transaction id for every wallet credit/debit that does NOT come from a payment gateway
// (sell, scratch card, reward, referral bonus, wallet refund ...).
// Everything comes from a single Prefix Management row:
//
//     title: "TRANSACTION"      titleValue: "transaction"
//
// Same pattern the sell order number already uses: bump currentNumber atomically,
// then let buildRequestNumber() format it (prefix / separators / date / suffix).
//
// Pass the transaction client when you have one so the counter rolls back with the wallet row:
//     transactionId: await generateTxnId(tx)
// Outside a transaction, pass prisma (the increment is still a single atomic UPDATE).

const { buildRequestNumber } = require("./Invoice/invoiceService");

const TXN_TITLE_VALUE = "transaction";
const TXN_TITLE = "TRANSACTION";

async function generateTxnId(db) {
  const config = await db.amigoChitOrderPrefix.findFirst({
    where: {
      OR: [
        { titleValue: TXN_TITLE_VALUE },
        { title: { equals: TXN_TITLE, mode: "insensitive" } },
      ],
    },
  });

  if (!config) {
    throw new Error(
      `Prefix settings not found: add a "${TXN_TITLE}" row (titleValue "${TXN_TITLE_VALUE}") in Prefix Management`
    );
  }

  // Atomic: the UPDATE takes the row lock, so two transactions never get the same number.
  const updated = await db.amigoChitOrderPrefix.update({
    where: { id: config.id },
    data: { currentNumber: { increment: 1 } },
  });

  // honour the configured starting number (same rule as the sell order number)
  const startingNumber = Number(config.startingNumber || 1);
  const nextNumber = Math.max(Number(updated.currentNumber), startingNumber);

  if (nextNumber !== Number(updated.currentNumber)) {
    await db.amigoChitOrderPrefix.update({
      where: { id: config.id },
      data: { currentNumber: nextNumber },
    });
  }

  return buildRequestNumber(updated, nextNumber, new Date());
}

module.exports = { generateTxnId, TXN_TITLE_VALUE, TXN_TITLE };