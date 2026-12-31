import { createHash } from "node:crypto";

export const sha1 = (input) =>
    createHash("sha1").update(input).digest();
