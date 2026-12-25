// ============================================================
// PROJECT-SPECIFIC LOOKUPS
// The purity_types, old purchase category and metal rate models
// were not shared. Complete these two functions.
// ============================================================

// Must return: [{ id: 2, name: "22K", value: 91.6, ratePerGram: 13921 }]
async function getPurities(prisma, metalType) {
  const purities = await prisma.purityType.findMany({
    where: {
      metalType,
      status: "active",
    },
    orderBy: { sortOrder: "asc" },
    select: {
      id: true,
      purityName: true,   // → mapped to "name"
      value: true,        // purity percentage e.g. 91.6
      ratePerGram: true,
    },
  });

  if (!purities.length) throw new Error(`No purities found for ${metalType}`);

  return purities.map((p) => ({
    id: p.id,
    name: p.purityName,
    value: p.value,
    ratePerGram: p.ratePerGram,
  }));
}

// Must return: [{ id: 1, name: "Ring" }]
async function getCategories(prisma, metalType) {
  throw new Error("getCategories() is not connected to the category table");
}

module.exports = { getPurities, getCategories };