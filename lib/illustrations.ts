// Pair each reading with an illustration by its permanent number.
export const scenes = [
  {
    name: "awakening",
    title: "Awakening",
    color: "#cbb3ff",
    ids: [1, 18, 29, 38, 44, 55, 74, 79, 83, 91, 112, 123, 133],
  },
  {
    name: "stuck",
    title: "Into the storm",
    color: "#99d8ff",
    ids: [16, 23, 30, 51, 57, 67, 77, 82, 93, 97, 108, 127, 134, 147],
  },
  {
    name: "focus",
    title: "Still fire",
    color: "#ffa995",
    ids: [2, 14, 26, 37, 47, 56, 75, 81, 84, 89, 103, 114, 125, 140, 146],
  },
  {
    name: "courage",
    title: "Lionheart",
    color: "#ffcb81",
    ids: [17, 31, 49, 52, 73, 80, 88, 96, 100, 105, 142],
  },
  {
    name: "peace",
    title: "Still waters",
    color: "#9af1c7",
    ids: [
      4, 12, 21, 27, 33, 43, 50, 53, 61, 65, 86, 95, 101, 111, 118, 124, 135,
      138, 141,
    ],
  },
  {
    name: "release",
    title: "Unbound",
    color: "#ffafc8",
    ids: [
      5, 10, 28, 40, 48, 60, 64, 66, 87, 94, 104, 115, 120, 126, 132, 136, 143,
      149,
    ],
  },
  {
    name: "purpose",
    title: "The summit",
    color: "#ffcd8a",
    ids: [
      7, 11, 15, 25, 39, 45, 54, 59, 70, 78, 85, 98, 107, 117, 122, 131, 145,
      150,
    ],
  },
  {
    name: "faith",
    title: "Devotion",
    color: "#a3dcff",
    ids: [3, 8, 13, 32, 36, 42, 102, 109, 121, 128, 144],
  },
  {
    name: "cosmos",
    title: "Infinity",
    color: "#e0c3ff",
    ids: [6, 20, 24, 34, 46, 62, 69, 72, 99, 110, 113, 119, 130, 139, 148],
  },
  {
    name: "roots",
    title: "Deep roots",
    color: "#ffda9c",
    ids: [9, 19, 22, 35, 41, 58, 63, 68, 71, 76, 90, 92, 106, 116, 129, 137],
  },
];
export type Scene = (typeof scenes)[number];
export function imageUrl(scene: Scene) {
  return scene.name === "roots"
    ? "/roots.webp"
    : "/aura/" + scene.name + ".webp";
}
export function artwork(scene: Scene) {
  return "url(" + imageUrl(scene) + ")";
}
const byQuote = new Map(
  scenes.flatMap((scene) => scene.ids.map((id) => [id, scene] as const)),
);
export function illustration(n: number) {
  return byQuote.get(n) ?? scenes[0];
}
