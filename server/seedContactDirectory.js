import { runSeed } from "./utils/runSeed.js";
import Contact, {
  ENCRYPTED_CONTACT_FIELDS,
  contactScope,
} from "./models/Contact.js";
import { decryptRecords, encryptFields } from "./services/eciesService.js";

// Only shared numbers are seeded. Staff and committee contacts are added by
// those people themselves, so that each one has an owner.
const defaultContacts = [
  {
    category: "emergency",
    name: "Fire Service",
    phone: "01700000000",
    designation: "Fire Response Unit",
  },
  {
    category: "emergency",
    name: "Ambulance Service",
    phone: "01711111111",
    designation: "Medical Emergency",
  },
  {
    category: "emergency",
    name: "Police Station",
    phone: "01722222222",
    designation: "Emergency Security",
  },
  {
    category: "emergency",
    name: "City General Hospital",
    phone: "01733333333",
    designation: "Urgent Care",
  },
  {
    category: "emergency",
    name: "Building Security Desk",
    phone: "01844444444",
    designation: "Entry Control",
  },
  {
    category: "other",
    name: "Internet Provider",
    phone: "01900000000",
    designation: "Broadband Support",
  },
];

const seedContacts = async () => {
  // Names are encrypted, so existing contacts are decrypted before comparing.
  const documents = await Contact.find().lean();
  const details = await decryptRecords(
    documents,
    contactScope,
    ENCRYPTED_CONTACT_FIELDS
  );
  if (details.includes(null)) {
    throw new Error(
      "Some contacts are not encrypted or cannot be verified. Run `npm run ecc:migrate` first."
    );
  }
  const existing = new Set(
    documents.map(({ category }, index) => `${category} / ${details[index].name}`)
  );

  for (const { category, ...item } of defaultContacts) {
    const label = `${category} / ${item.name}`;

    if (existing.has(label)) {
      console.log(`Already exists: ${label}`);
      continue;
    }

    const contact = new Contact({ category });
    contact.set(await encryptFields(contactScope(contact), contact._id, item));
    await contact.save();
    console.log(`Added contact: ${label}`);
  }
};

await runSeed("Contact directory", seedContacts);
