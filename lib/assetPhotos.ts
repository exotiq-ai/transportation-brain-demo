import photos from "@/lib/photos/tractors.json";

const models = [
  "White · High-roof sleeper",
  "Crimson · High-roof sleeper",
  "Navy · High-roof sleeper",
  "White · Day cab",
  "Silver · Mid-roof sleeper",
  "Blue · Day cab",
];

// Illustrative fleet types, shared across the simulation. Keep the same assignment
// in directory, inspection, follow mode and wall stories, regardless of playback.
export function assetPhoto(unit: string) {
  const digits = unit.replace(/\D/g, "");
  const index = Math.abs((Number(digits) || 4417) - 4417) % photos.length;
  const description = models[index];
  return {
    src: photos[index],
    alt: `Illustrative tractor for unit ${unit}. ${description.replace(" · ", " ")}.`,
    description,
  };
}
