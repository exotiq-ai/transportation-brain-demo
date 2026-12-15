// The five storyline threads (handoff section 8.5). The generator shapes the
// seeded data so these numbers fall out of the same KPI functions the UI uses.
export const storyline = {
  deadhead: {
    fleetThisWeekPct: 5.4,
    hubId: "detroit",
    hubThisWeekPct: 8.1,
    /** Detroit's normal level, used to size how many Thursday loads came back empty. */
    hubNormalPct: 5.1,
    /** Outbound lanes that lost their Thursday backhaul. */
    laneDestinations: ["columbus", "cincinnati", "indiana"],
    customer: "Great Lakes Auto Components",
    oldDay: "Thursday",
    newDay: "Friday",
    /** Days before the demo day that the change took effect. */
    effectiveDay: -9,
    thursdayDay: -6,
    nextThursdayDay: 1,
  },
  underpriced: {
    /** [origin hub, destination hub, rate index today] */
    lanes: [
      ["indiana", "charlotte", 88.4],
      ["charlotte", "columbus", 90.6],
      ["columbus", "darien", 89.2],
      ["cincinnati", "charlotte", 87.1],
      ["darien", "detroit", 91.3],
      ["charlotte", "indiana", 86.5],
    ] as [string, string, number][],
    /** How many of them the agent proposes to reprice first. */
    proposeCount: 2,
  },
  workforce: {
    hubId: "columbus",
    weekOffset: 1,
    pct: 101,
    driversOnTimeOff: 4,
    trucksInShop: 3,
    hosLimited: 2,
  },
  fuel: { hubId: "cincinnati", minutesApart: 40, day: -2, locations: ["Florence, KY", "Dayton, OH"] },
  costPerMile: { mtd: 2.03, lastMonth: 1.99 },
  truck: { unit: "4417", hubId: "detroit", destination: "charlotte", customer: "Carolina Home Products" },
  manifest: { askLoadId: "L-20417" },
};
