// const fs = require('fs');
// const path = require('path');
// const { PrismaClient } = require('@prisma/client');

// const prisma = new PrismaClient();

// function loadFixture(fileName) {
//   const fixturePath = path.join(__dirname, 'fixtures', fileName);
//   return JSON.parse(fs.readFileSync(fixturePath, 'utf8'));
// }

// async function main() {
//   const countries = loadFixture('amigo-countries.json');
//   const states = loadFixture("amigo-states.json");
//   const pincodes = loadFixture("amigo-district-localities.json");

//   for (const country of countries) {
//     const normalizedCountry = {
//       contid: String(country.contid ?? country.id ?? ''),
//       countryCode: country.country_code ?? country.countryCode ?? null,
//       phoneCode: country.phone_code ? Number(country.phone_code) : (country.phoneCode ?? null),
//       name: country.name ?? 'Unknown',
//       seourl: country.seourl ?? (country.name ? String(country.name).toLowerCase().replace(/\s+/g, '-') : ''),
//       currencyName: country.currency_name ?? country.currencyName ?? country.name ?? 'Unknown',
//       currencyType: country.currency_type ?? country.currencyType ?? 'USD',
//       currencySymbol: country.currency_symbol ?? country.currencySymbol ?? '$',
//       currencyValue: country.currency_value ? Number(country.currency_value) : (country.currencyValue ?? 1),
//       metaTitle: Buffer.from(country.meta_title || country.metaTitle || ''),
//       metaKeyword: Buffer.from(country.meta_keyword || country.metaKeyword || ''),
//       metaDescription: Buffer.from(country.meta_description || country.metaDescription || ''),
//       description: Buffer.from(country.description || ''),
//       status: country.status ?? 'Active',
//       dateAdded: country.dateAdded ? new Date(country.dateAdded) : new Date(),
//       default: country.default ?? 'No',
//     };

//     let existingCountry = null;

//     if (normalizedCountry.countryCode) {
//       existingCountry = await prisma.amigoCountry.findFirst({
//         where: { countryCode: normalizedCountry.countryCode },
//       });
//     }

//     if (!existingCountry && normalizedCountry.name) {
//       existingCountry = await prisma.amigoCountry.findFirst({
//         where: { name: normalizedCountry.name },
//       });
//     }

//     if (existingCountry) {
//       await prisma.amigoCountry.update({
//         where: { id: existingCountry.id },
//         data: normalizedCountry,
//       });
//     } else {
//       await prisma.amigoCountry.create({ data: normalizedCountry });
//     }
//   }

//   console.log('Country seed completed.');



//  for (const state of states) {
//     const normalizedState = {
//       countryId:
//         state.countryid ??
//         state.countryId ??
//         null,

//       stateCode:
//         state.state_code ??
//         state.stateCode ??
//         null,

//       name:
//         state.name ??
//         "Unknown",

//       contid:
//         state.contid ??
//         "",

//       seourl:
//         state.seourl ??
//         (
//           state.name
//             ? String(state.name)
//                 .toLowerCase()
//                 .replace(/\s+/g, "-")
//             : ""
//         ),

//       status:
//         state.status ??
//         "Active",

//       featured:
//         state.featured ??
//         "",

//       description:
//         state.description ??
//         "",

//       taxAmt:
//         state.tax_amt ??
//         state.taxAmt ??
//         "0",
//     };

//     // ---------------------------------------------------------
//     // FIND EXISTING STATE
//     // ---------------------------------------------------------

//     let existingState = null;

//     if (
//       normalizedState.countryId &&
//       normalizedState.stateCode
//     ) {
//       existingState =
//         await prisma.amigoState.findFirst({
//           where: {
//             countryId:
//               String(normalizedState.countryId),

//             stateCode:
//               normalizedState.stateCode,
//           },
//         });
//     }

//     // Fallback: state name + country
//     if (
//       !existingState &&
//       normalizedState.name
//     ) {
//       existingState =
//         await prisma.amigoState.findFirst({
//           where: {
//             countryId:
//               String(normalizedState.countryId),

//             name:
//               normalizedState.name,
//           },
//         });
//     }

//     if (existingState) {
//       await prisma.amigoState.update({
//         where: {
//           id: existingState.id,
//         },

//         data: normalizedState,
//       });
//     }
//     else {
//       await prisma.amigoState.create({
//         data: normalizedState,
//       });
//     }
//   }

//   console.log("States seeded successfully.");

// for (const pincode of pincodes) {
//   const normalizedPincode = {
//     pincode:
//       pincode.pincode != null
//         ? String(pincode.pincode)
//         : null,

//     district:
//       pincode.district ?? null,

//     division:
//       pincode.division ?? null,

//     locality:
//       pincode.locality ?? null,

//     region:
//       pincode.region ?? null,

//     circle:
//       pincode.circle ?? null,

//     state:
//       pincode.state ?? null,
//   };

//   const existingPincode =
//     await prisma.amigoPincode.findFirst({
//       where: {
//         pincode: normalizedPincode.pincode,
//         locality: normalizedPincode.locality,
//       },
//     });

//   if (existingPincode) {
//     await prisma.amigoPincode.update({
//       where: {
//         id: existingPincode.id,
//       },
//       data: normalizedPincode,
//     });
//   }

//   // ---------------------------------------------------------
//   // CREATE
//   // ---------------------------------------------------------

//   else {
//     await prisma.amigoPincode.create({
//       data: normalizedPincode,
//     });
//   }
// }
// }

// console.log("Pincodes seeded successfully.");

// main()
//   .catch((error) => {
//     console.error(error);
//     process.exit(1);
//   })
//   .finally(async () => {
//     await prisma.$disconnect();
//   });



const fs = require("fs");
const path = require("path");
const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();

function loadFixture(fileName) {
  const fixturePath = path.join(__dirname, "fixtures", fileName);
  return JSON.parse(fs.readFileSync(fixturePath, "utf8"));
}

async function main() {
  // =========================================================
  // LOAD FIXTURES
  // =========================================================

  const countries = loadFixture("amigo-countries.json");
  const states = loadFixture("amigo-states.json");
  const pincodes = loadFixture("amigo-district-localities.json");

  console.log(`Countries found: ${countries.length}`);
  console.log(`States found: ${states.length}`);
  console.log(`Pincodes found: ${pincodes.length}`);

  // =========================================================
  // COUNTRIES
  // =========================================================

  for (const country of countries) {
    const normalizedCountry = {
      contid: String(country.contid ?? country.id ?? ""),

      countryCode:
        country.country_code ??
        country.countryCode ??
        null,

      phoneCode:
        country.phone_code
          ? Number(country.phone_code)
          : country.phoneCode ?? null,

      name:
        country.name ??
        "Unknown",

      seourl:
        country.seourl ??
        (
          country.name
            ? String(country.name)
                .toLowerCase()
                .replace(/\s+/g, "-")
            : ""
        ),

      currencyName:
        country.currency_name ??
        country.currencyName ??
        country.name ??
        "Unknown",

      currencyType:
        country.currency_type ??
        country.currencyType ??
        "USD",

      currencySymbol:
        country.currency_symbol ??
        country.currencySymbol ??
        "$",

      currencyValue:
        country.currency_value
          ? Number(country.currency_value)
          : country.currencyValue ?? 1,

      metaTitle: Buffer.from(
        country.meta_title ||
          country.metaTitle ||
          ""
      ),

      metaKeyword: Buffer.from(
        country.meta_keyword ||
          country.metaKeyword ||
          ""
      ),

      metaDescription: Buffer.from(
        country.meta_description ||
          country.metaDescription ||
          ""
      ),

      description: Buffer.from(
        country.description || ""
      ),

      status:
        country.status ??
        "Active",

      dateAdded:
        country.dateAdded
          ? new Date(country.dateAdded)
          : new Date(),

      default:
        country.default ??
        "No",
    };

    // ---------------------------------------------------------
    // FIND EXISTING COUNTRY
    // ---------------------------------------------------------

    let existingCountry = null;

    if (normalizedCountry.countryCode) {
      existingCountry =
        await prisma.amigoCountry.findFirst({
          where: {
            countryCode:
              normalizedCountry.countryCode,
          },
        });
    }

    // Fallback to country name
    if (
      !existingCountry &&
      normalizedCountry.name
    ) {
      existingCountry =
        await prisma.amigoCountry.findFirst({
          where: {
            name:
              normalizedCountry.name,
          },
        });
    }

    // ---------------------------------------------------------
    // UPDATE / CREATE
    // ---------------------------------------------------------

    if (existingCountry) {
      await prisma.amigoCountry.update({
        where: {
          id: existingCountry.id,
        },
        data: normalizedCountry,
      });
    } else {
      await prisma.amigoCountry.create({
        data: normalizedCountry,
      });
    }
  }

  console.log("Country seed completed.");

  // =========================================================
  // STATES
  // =========================================================

  for (const state of states) {
    const normalizedState = {
      countryid:
        state.countryid != null
          ? Number(state.countryid)
          : state.countryId != null
            ? Number(state.countryId)
            : null,

      stateCode:
        state.state_code ??
        state.stateCode ??
        null,

      name:
        state.name ??
        "Unknown",

      contid:
        state.contid ??
        "",

      seourl:
        state.seourl ??
        (
          state.name
            ? String(state.name)
                .toLowerCase()
                .replace(/\s+/g, "-")
            : ""
        ),

      status:
        state.status ??
        "Active",

      featured:
        state.featured ??
        "",

      description: Buffer.from(state.description ?? ""),

      taxAmt:
        state.tax_amt ??
        state.taxAmt ??
        "0",
    };

    // ---------------------------------------------------------
    // FIND EXISTING STATE
    // ---------------------------------------------------------

    let existingState = null;

    if (
      normalizedState.countryid != null &&
      normalizedState.stateCode
    ) {
      existingState =
        await prisma.amigoStates.findFirst({
          where: {
            countryid:
              normalizedState.countryid,

            stateCode:
              normalizedState.stateCode,
          },
        });
    }

    // ---------------------------------------------------------
    // FALLBACK: STATE NAME + COUNTRY
    // ---------------------------------------------------------

    if (
      !existingState &&
      normalizedState.countryid != null &&
      normalizedState.name
    ) {
      existingState =
        await prisma.amigoStates.findFirst({
          where: {
            countryid:
              normalizedState.countryid,

            name:
              normalizedState.name,
          },
        });
    }

    // ---------------------------------------------------------
    // UPDATE / CREATE
    // ---------------------------------------------------------

    if (existingState) {
      await prisma.amigoStates.update({
        where: {
          id: existingState.id,
        },

        data: normalizedState,
      });
    } else {
      await prisma.amigoStates.create({
        data: normalizedState,
      });
    }
  }

  console.log("States seeded successfully.");

  // =========================================================
  // PINCODES
  // =========================================================

  for (const pincode of pincodes) {
    const normalizedPincode = {
      pincode:
        pincode.pincode != null
          ? String(pincode.pincode)
          : null,

      district:
        pincode.district ??
        null,

      division:
        pincode.division ??
        null,

      locality:
        pincode.locality ??
        null,

      region:
        pincode.region ??
        null,

      circle:
        pincode.circle ??
        null,

      state:
        pincode.state ??
        null,
    };

    // ---------------------------------------------------------
    // FIND EXISTING PINCODE
    // ---------------------------------------------------------

    const existingPincode =
      await prisma.amigoDistrictLocalities.findFirst({
        where: {
          pincode:
            normalizedPincode.pincode,

          locality:
            normalizedPincode.locality,
        },
      });

    // ---------------------------------------------------------
    // UPDATE
    // ---------------------------------------------------------

    if (existingPincode) {
      await prisma.amigoDistrictLocalities.update({
        where: {
          id: existingPincode.id,
        },

        data: normalizedPincode,
      });
    }

    // ---------------------------------------------------------
    // CREATE
    // ---------------------------------------------------------

    else {
      await prisma.amigoDistrictLocalities.create({
        data: normalizedPincode,
      });
    }
  }

  console.log("Pincodes seeded successfully.");
}

// =========================================================
// RUN SEED
// =========================================================

main()
  .catch((error) => {
    console.error("Seed failed:");
    console.error(error);

    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });