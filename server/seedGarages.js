import Garage from "./models/Garage.js";
import { createEncryptedGarage, decryptGarages } from "./services/garageCrypto.js";
import { runSeed } from "./utils/runSeed.js";

const defaultGarages = [
  { name: "Garage 1", slotNumber: "G-01", description: "Basement slot", owner: "10-A", contactNo: "01383838383" },
  { name: "Garage 2", slotNumber: "G-02", description: "Basement slot", owner: "10-B", contactNo: "01383838384" },
  { name: "Garage 3", slotNumber: "G-03", description: "Basement slot", owner: "11-A", contactNo: "01383838385" },
  { name: "Garage 4", slotNumber: "G-04", description: "Basement slot", owner: "11-B", contactNo: "01383838386" },
  { name: "Garage 5", slotNumber: "G-05", description: "Basement slot", owner: "12-A", contactNo: "01383838387" },
];

const seedGarages = async () => {
  const stored = await Garage.find();
  const existing = await decryptGarages(stored);
  // Creating more would duplicate garages that are not encrypted yet.
  if (existing.length !== stored.length) {
    throw new Error("Some garages cannot be decrypted. Run ecc:migrate first.");
  }
  for (const garage of defaultGarages) {
    const exists = existing.some((item) => item.slotNumber === garage.slotNumber);
    if (!exists) {
      await createEncryptedGarage(garage);
      console.log(`Added garage ${garage.slotNumber}`);
    } else {
      console.log(`Already exists ${garage.slotNumber}`);
    }
  }
};

await runSeed("Garage", seedGarages);
