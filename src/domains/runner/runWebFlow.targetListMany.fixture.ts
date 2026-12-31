import { flow } from "@qawolf/flows/web";

export default flow(
  "target list",
  { target: ["Web - Chrome", "Web - Firefox"], launch: true },
  async (_ctx) => {},
);
