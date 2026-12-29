import { generateRsaKeyPair } from "../utils/rsa.js";

const rootKey = generateRsaKeyPair({ bits: 1024 });
const rootKeyring = {
    activeKeyId: rootKey.keyId,
    keys: [rootKey]
};

console.log("Save this as an environment secret; do not commit it:");
console.log(`RSA_KEYRING_ROOT_KEYS='${JSON.stringify(rootKeyring)}'`);
