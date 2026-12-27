export const LEVELS = [
  { id: "beginner", name: "Beginner", sample: "yellow, think, world" },
  { id: "intermediate", name: "Intermediate", sample: "island, recipe, knowledge" },
  { id: "advanced", name: "Advanced", sample: "hierarchy, choreography" },
];

export const findLevel = (id) => LEVELS.find((level) => level.id === id) || LEVELS[0];
