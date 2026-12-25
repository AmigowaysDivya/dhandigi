const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

function loadFixture(fileName) {
  const fixturePath = path.join(__dirname, 'fixtures', fileName);
  return JSON.parse(fs.readFileSync(fixturePath, 'utf8'));
}

async function main() {
  const roles = loadFixture('sample-roles.json');
  const users = loadFixture('sample-users.json');
  const amigoUsers = loadFixture('sample-amigo-users.json');

  for (const roleData of roles) {
    await prisma.role.upsert({
      where: { name: roleData.name },
      update: {},
      create: roleData,
    });
  }

  const roleMap = await prisma.role.findMany({
    where: { name: { in: roles.map((role) => role.name) } },
  });

  const roleByName = Object.fromEntries(roleMap.map((role) => [role.name, role]));

  for (const userData of users) {
    const passwordHash = await bcrypt.hash(userData.password, 10);

    await prisma.user.upsert({
      where: { email: userData.email },
      update: {
        name: userData.name,
        passwordHash,
        roleId: roleByName[userData.roleName].id,
        isActive: true,
      },
      create: {
        name: userData.name,
        email: userData.email,
        passwordHash,
        roleId: roleByName[userData.roleName].id,
        isActive: true,
      },
    });
  }

  for (const sampleUser of amigoUsers) {
    const existingUser = await prisma.amigoUsers.findFirst({
      where: {
        OR: [
          { customerId: sampleUser.customerId },
          { email: sampleUser.email },
          { phoneNumber: sampleUser.phoneNumber },
        ],
      },
    });

    const userData = {
      customerId: sampleUser.customerId,
      customerSeries: 1,
      fullName: sampleUser.fullName,
      guardianName: sampleUser.fullName,
      // loginUserType: 'user',
      userName: sampleUser.userName,
      lastName: sampleUser.lastName,
      email: sampleUser.email,
      phoneCode: sampleUser.phoneCode,
      phoneNumber: sampleUser.phoneNumber,
      whatsappNumber: sampleUser.whatsappNumber,
      password: sampleUser.password,
      mpin: '1234',
      mpinStatus: 'set',
      status: sampleUser.status,
      isVerified: sampleUser.isVerified,
      otp: '1234',
      verifyCode: sampleUser.verifyCode,
      phoneVerificationCode: sampleUser.phoneVerificationCode,
      group: sampleUser.group,
      aboutUs: sampleUser.aboutUs,
      referralKey: sampleUser.referralKey,
      lastLoginIp: sampleUser.lastLoginIp,
      lastLoginDate: new Date(),
      lastLogoutDate: new Date(),
      appVersion: '1.0.0',
      commision: '0',
      isSubadmin: 0,
      created: new Date(),
      modified: new Date(),
    };

    const createdUser = existingUser
      ? await prisma.amigoUsers.update({
        where: { id: existingUser.id },
        data: userData,
      })
      : await prisma.amigoUsers.create({ data: userData });

    const userId = createdUser.id;

    if (sampleUser.profile) {
      await prisma.amigoUserProfile.upsert({
        where: { userId },
        update: sampleUser.profile,
        create: { userId, ...sampleUser.profile },
      });
    }

    if (sampleUser.address) {
      await prisma.amigoUserAddress.upsert({
        where: { userId },
        update: sampleUser.address,
        create: { userId, ...sampleUser.address },
      });
    }

    if (sampleUser.kyc) {
      await prisma.amigoUserKyc.upsert({
        where: { userId },
        update: sampleUser.kyc,
        create: { userId, ...sampleUser.kyc },
      });
    }

    if (sampleUser.bank) {
      await prisma.amigoUserBank.upsert({
        where: { userId },
        update: sampleUser.bank,
        create: { userId, ...sampleUser.bank },
      });
    }

    if (sampleUser.nominee) {
      await prisma.amigoUserNominee.upsert({
        where: { userId },
        update: sampleUser.nominee,
        create: { userId, ...sampleUser.nominee },
      });
    }

    if (sampleUser.billingAddress) {
      await prisma.amigoUserBillingAddress.upsert({
        where: { userId },
        update: sampleUser.billingAddress,
        create: { userId, ...sampleUser.billingAddress },
      });
    }

    if (sampleUser.settings) {
      await prisma.amigoUserSettings.upsert({
        where: { userId },
        update: sampleUser.settings,
        create: { userId, ...sampleUser.settings },
      });
    }

    if (sampleUser.shippingAddresses?.length) {
      for (const address of sampleUser.shippingAddresses) {
        await prisma.amigoShippingAddress.create({
          data: { userId, ...address, altPhone: Number(address.altPhone) },
        });
      }
    }
  }

  console.log('Fixture-based sample data prepared.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
