// Visible text for the app shell (gate D2: English now, one messages file per screen).
export const layoutMessages = {
  appName: "Call portal",
  nav: { calls: "Calls", followUps: "Follow-ups", context: "Context", team: "Team", admin: "Admin" },
  viewingAs: (name: string) => `You are viewing ${name} as platform admin. Every call you open is logged.`,
  stopViewing: "Stop viewing",
  chooseBusiness: "Choose a business…",
  business: "Business",
  signOut: "Sign out",
  platformAdmin: "Admin",
  roles: { owner: "Owner", viewer: "Viewer" } as Record<string, string>,
  comingSoon: (what: string, iteration: string) => `${what} is planned (iteration ${iteration}).`,
};
