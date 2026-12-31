import { createHmac } from "node:crypto";

export const hmac = (algorithm, key, message) =>
    createHmac(algorithm, key).update(message).digest();
