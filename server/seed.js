import Resource from "./models/Resource.js";
import { decryptResources, setResourceText } from "./services/spaceCrypto.js";
import { runSeed } from "./utils/runSeed.js";

const defaultResources = [
    { name: "Community Room", category: "space", description: "Shared indoor space for gatherings and events" },
    { name: "Rooftop", category: "space", description: "Open-air rooftop area" },
    { name: "BBQ Area", category: "space", description: "Outdoor barbecue and grilling area" },
    { name: "Meeting Room", category: "space", description: "Small room for meetings" },
    { name: "Gym", category: "facility", description: "Fitness center" },
    { name: "Swimming Pool", category: "facility", description: "Community swimming pool" },
];

const seedResources = async () => {
    const stored = await Resource.find();
    const existing = await decryptResources(stored);
    // Creating more would duplicate records that are not encrypted yet.
    if (existing.length !== stored.length) {
        throw new Error("Some spaces cannot be decrypted. Run ecc:migrate first.");
    }
    for (const item of defaultResources) {
        const exists = existing.some((resource) => resource.name === item.name);

        if (!exists) {
            const resource = new Resource({ category: item.category });
            await setResourceText(resource, item);
            await resource.save();
            console.log(`Added: ${item.name}`);
        } else {
            console.log(`Already exists: ${item.name}`);
        }
    }
};

await runSeed("Resource", seedResources);
