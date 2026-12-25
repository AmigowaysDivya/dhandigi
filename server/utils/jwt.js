import jwt from "jsonwebtoken";
import dotenv from "dotenv";

dotenv.config();

const SECRET = process.env.JWT_SECRET;
const EXPIRES_IN = process.env.JWT_EXPIRES_IN || "7d";

if (!SECRET) {
  console.warn(
    "[auth] JWT_SECRET is not set in .env — using an insecure fallback. " +
      "Set JWT_SECRET before deploying anywhere real."
  );
}

const EFFECTIVE_SECRET = SECRET || "dev-only-insecure-secret-change-me";

export function signToken(payload) {
  return jwt.sign(payload, EFFECTIVE_SECRET, { expiresIn: EXPIRES_IN });
}

export function verifyToken(token) {
  return jwt.verify(token, EFFECTIVE_SECRET);
}
