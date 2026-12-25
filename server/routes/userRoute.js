const express = require('express');
const router = express.Router();
const prisma = require('../prisma');

function buildUserSearchWhere({ id, email, mobile, name, query }) {
  const normalizedName = name?.toString().trim();
  const normalizedEmail = email?.toString().trim();
  const normalizedMobile = mobile?.toString().trim();
  const normalizedQuery = query?.toString().trim();

  if (id) {
    return { id: Number(id) };
  }

  if (normalizedEmail) {
    return { email: normalizedEmail };
  }

  const searchTerm = normalizedQuery || normalizedName || normalizedMobile;

  if (searchTerm) {
    const isNumeric = /^\d+$/.test(searchTerm);

    return {
      OR: [
        { fullName: { contains: searchTerm, mode: 'insensitive' } },
        { userName: { contains: searchTerm, mode: 'insensitive' } },
        { customerId: { contains: searchTerm, mode: 'insensitive' } },
        { email: { contains: searchTerm, mode: 'insensitive' } },
        { phoneNumber: { contains: searchTerm, mode: 'insensitive' } },
        { whatsappNumber: { contains: searchTerm, mode: 'insensitive' } },
        ...(isNumeric ? [{ phoneNumber: { startsWith: searchTerm, mode: 'insensitive' } }] : []),
      ],
    };
  }

  return {};
}

router.get('/user', async (req, res) => {
  try {
    const { id, email, mobile, name, passbook, query } = req.query;
    const searchValue = id ?? email ?? mobile ?? name ?? passbook ?? query;

    if (!searchValue || String(searchValue).trim() === '') {
      return res.status(400).json({ message: 'Please provide an id, email, mobile, name, or passbook number' });
    }

    const normalizedSearch = String(searchValue).trim();

    let matchedUserIds = [];

    if (normalizedSearch) {
      const chitOrders = await prisma.amigoChitOrder.findMany({
        where: {
          passbookNumber: {
            contains: normalizedSearch,
            mode: 'insensitive',
          },
        },
        select: { userId: true },
        take: 50,
      });

      matchedUserIds = chitOrders
        .map((order) => order.userId)
        .filter((userId) => Number.isInteger(userId));
    }

    const where = buildUserSearchWhere({
      id,
      email,
      mobile,
      name,
      query: normalizedSearch,
    });

    const users = await prisma.amigoUsers.findMany({
      where: {
        ...(matchedUserIds.length ? { id: { in: matchedUserIds } } : {}),
        ...where,
      },
      select: {
        id: true,
        customerId: true,
        fullName: true,
        userName: true,
        email: true,
        phoneNumber: true,
        whatsappNumber: true,
        status: true,
        isVerified: true,
        created: true,
        modified: true,
      },
      orderBy: { created: 'desc' },
      take: 20,
    });

    if (!users.length) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.json({ users: users.length === 1 ? users[0] : users });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

router.get('/user/:id', async (req, res) => {
  try {
    const userId = Number(req.params.id);

    if (!Number.isInteger(userId)) {
      return res.status(400).json({ message: 'Invalid user id' });
    }

    const user = await prisma.amigoUsers.findUnique({
      where: { id: userId },
      select: {
        id: true,
        customerId: true,
        fullName: true,
        userName: true,
        email: true,
        phoneNumber: true,
        whatsappNumber: true,
        status: true,
        isVerified: true,
        created: true,
        modified: true,
      },
    });

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.json({ user });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
