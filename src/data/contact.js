export const contact = {
  intro: {
    visible: true,
    title: "Let's work together.",
    description: "[Describe your availability and the kinds of game development projects you’d like to collaborate on.]",
  },
  email: { visible: true, address: null },
  profiles: {
    visible: true,
    items: [
      { name: "GitHub", url: null },
      { name: "LinkedIn", url: null },
      { name: "Itch.io", url: null, showInMenu: false },
    ],
  },
};

export function getVisibleProfiles() {
  const { visible, items } = contact.profiles;
  return visible ? items.filter((profile) => profile.visible !== false) : [];
}
