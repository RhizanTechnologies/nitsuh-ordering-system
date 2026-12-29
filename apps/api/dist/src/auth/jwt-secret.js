"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getJwtSecret = getJwtSecret;
require("dotenv/config");
const crypto_1 = require("crypto");
const PUBLISHED_SECRET = 'nitsuh_cafe_jwt_super_secret_key_2026_xyz';
let cachedSecret = null;
function getJwtSecret() {
    if (cachedSecret)
        return cachedSecret;
    const configured = process.env.JWT_SECRET?.trim();
    if (configured && configured !== PUBLISHED_SECRET) {
        cachedSecret = configured;
        return cachedSecret;
    }
    console.warn('JWT_SECRET is missing or still the example value. Set a private JWT_SECRET in the environment.');
    cachedSecret = process.env.DATABASE_URL
        ? (0, crypto_1.createHash)('sha256').update(`nitsuh-jwt:${process.env.DATABASE_URL}`).digest('hex')
        : (0, crypto_1.randomBytes)(32).toString('hex');
    return cachedSecret;
}
//# sourceMappingURL=jwt-secret.js.map