import { eciesDecryptText } from "../utils/ecc/decrypt.js";
import { ECIES_ALGORITHM, eciesEncryptText } from "../utils/ecc/encrypt.js";
import { readEccKeyring } from "./eccKeyManagement.js";

// Each field is stored as its own string, in the same style as the RSA user
// fields: ECIES-P256$1$<key ID>$<base64 of ephemeral key, tag and ciphertext>
//
// `scope` names the feature, for example "contacts/emergency". The scope, field
// name and record ID are covered by the integrity tag, so a value copied into
// another field, record or category is rejected.
const FIELD_PREFIX = "ECIES-P256$1";
const EPHEMERAL_KEY_BYTES = 65;
const TAG_BYTES = 32;

const recordContext = (scope, recordId) => `${scope}:${recordId}`;

const findKey = (keyring, keyId) => {
    const key = keyring.keys.find((entry) => entry.keyId === keyId);
    if (!key) throw new Error("ECC key version is unavailable");
    return key;
};

const fieldContext = (scope, field, recordId) =>
    recordContext(`${scope}/${field}`, recordId);

const packField = ({ keyId, ephemeralPublicKey, tag, ciphertext }) => {
    const bytes = Buffer.concat(
        [ephemeralPublicKey, tag, ciphertext].map((part) =>
            Buffer.from(part, "base64")
        )
    );
    return `${FIELD_PREFIX}$${keyId}$${bytes.toString("base64")}`;
};

const unpackField = (stored) => {
    const [name, version, keyId, encoded, ...extra] = String(stored).split("$");
    const bytes = Buffer.from(encoded || "", "base64");

    if (
        `${name}$${version}` !== FIELD_PREFIX ||
        !keyId ||
        extra.length > 0 ||
        bytes.length < EPHEMERAL_KEY_BYTES + TAG_BYTES ||
        bytes.toString("base64") !== encoded
    ) {
        throw new Error("Invalid encrypted field");
    }

    const tagEnd = EPHEMERAL_KEY_BYTES + TAG_BYTES;
    return {
        algorithm: ECIES_ALGORITHM,
        keyId,
        ephemeralPublicKey: bytes.subarray(0, EPHEMERAL_KEY_BYTES).toString("base64"),
        tag: bytes.subarray(EPHEMERAL_KEY_BYTES, tagEnd).toString("base64"),
        ciphertext: bytes.subarray(tagEnd).toString("base64")
    };
};

const decryptPackage = (keyring, encrypted, context) => {
    const key = findKey(keyring, encrypted?.keyId);
    return eciesDecryptText(
        encrypted,
        { keyId: key.keyId, ...key.privateKey },
        context
    );
};

const decryptWithKeyring = (keyring, scope, recordId, document, fields) =>
    Object.fromEntries(
        fields.map((field) => [
            field,
            decryptPackage(
                keyring,
                unpackField(document[field]),
                fieldContext(scope, field, recordId)
            )
        ])
    );

// Returns a copy of `values` with every entry encrypted.
export const encryptFields = async (scope, recordId, values) => {
    const keyring = await readEccKeyring();
    const key = findKey(keyring, keyring.activeKeyId);

    return Object.fromEntries(
        Object.entries(values).map(([field, value]) => [
            field,
            packField(
                eciesEncryptText(
                    value,
                    { keyId: key.keyId, ...key.publicKey },
                    fieldContext(scope, field, recordId)
                )
            )
        ])
    );
};

export const decryptFields = async (scope, recordId, document, fields) =>
    decryptWithKeyring(
        await readEccKeyring(),
        scope,
        recordId,
        document,
        fields
    );

// Reads the earlier format, one `encryptedData` object per record. Only the
// migration script needs this.
export const decryptBundle = async (scope, recordId, encryptedData) =>
    JSON.parse(
        decryptPackage(
            await readEccKeyring(),
            encryptedData,
            recordContext(scope, recordId)
        )
    );

// Reads the keyring once for a whole list. A record that is damaged, modified or
// not encrypted yet becomes null, so it cannot take the rest of the list down.
export const decryptRecords = async (documents, getScope, fields) => {
    const keyring = await readEccKeyring();
    return documents.map((document) => {
        const scope = getScope(document);
        try {
            return decryptWithKeyring(
                keyring,
                scope,
                document._id,
                document,
                fields
            );
        } catch {
            console.error(
                `Could not verify encrypted record ${recordContext(scope, document._id)}`
            );
            return null;
        }
    });
};
