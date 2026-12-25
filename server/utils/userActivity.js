const prisma = require("../prisma");

const ACTIVITY_PREFIX_TITLE = "Activity";
const ACTIVITY_SEQUENCE_PADDING = 3;

const getNextActivityId = async () => {
  const prefixConfig = await prisma.amigoChitOrderPrefix.findFirst({
    where: { title: ACTIVITY_PREFIX_TITLE },
    select: { prefix: true, startingNumber: true },
  });

  if (!prefixConfig?.prefix) {
    throw new Error(
      `Activity prefix configuration (${ACTIVITY_PREFIX_TITLE}) was not found.`,
    );
  }

  const prefix = String(prefixConfig.prefix).trim();
  const configuredStartingNumber = Number(prefixConfig.startingNumber);
  const startingNumber =
    Number.isInteger(configuredStartingNumber) && configuredStartingNumber > 0
      ? configuredStartingNumber
      : 1;

  const activities = await prisma.amigoUserActivity.findMany({
    where: { activityId: { startsWith: prefix } },
    select: { activityId: true },
    orderBy: { id: "desc" },
  });

  const lastSequence = activities.reduce((highestSequence, activity) => {
    const suffix = String(activity.activityId).slice(prefix.length);

    if (!/^\d+$/.test(suffix)) {
      return highestSequence;
    }

    return Math.max(highestSequence, Number(suffix));
  }, 0);

  const nextSequence = Math.max(startingNumber, lastSequence + 1);

  // A configured starting number such as 0001 is treated as sequence 1;
  // activity IDs use the ACT001 format requested for the Activity prefix.
  return `${prefix}${String(nextSequence).padStart(
    ACTIVITY_SEQUENCE_PADDING,
    "0",
  )}`;
};

const createUserActivity = async ({
  activityType,
  userId = null,
  orderId = null,
  source = null,
}) => {
  try {
    if (!activityType) {
      console.warn("Activity type is required");
      return null;
    }

    // Retry only a unique-key collision, which can occur when two activity
    // requests read the same next number concurrently.
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const activityId = await getNextActivityId();

      try {
        return await prisma.amigoUserActivity.create({
          data: {
            activityId,
            activityType,
            userId: userId !== null ? Number(userId) : null,
            orderId: orderId !== null ? Number(orderId) : null,
            source: source || undefined,
          },
        });
      } catch (error) {
        if (error?.code !== "P2002" || attempt === 2) {
          throw error;
        }
      }
    }

    return null;
  } catch (error) {
    console.error("Create user activity error:", error.message);
    return null;
  }
};

module.exports = {
  createUserActivity,
};
