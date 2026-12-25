const prisma = require("../prisma");

async function getTestAccount(userId) {
  if (!userId) return null;

  return prisma.amigoTestAccount.findUnique({
    where: { userId: Number(userId) },
  });
}

module.exports = { getTestAccount };
