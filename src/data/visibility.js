// These settings control presentation. Use project.status to unpublish a project.
export const visibility = {
  home: {
    hero: true,
    selectedWork: true,
    about: true,
    skills: true,
    contact: true,
  },
  projects: {
    introduction: true,
    grid: true,
  },
  // A project can override these defaults with its own visibility object.
  project: {
    navigation: true,
    introduction: true,
    sections: true,
  },
};
