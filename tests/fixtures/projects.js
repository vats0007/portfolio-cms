export const projects = [
  {
    id: 1,
    title: "[Project Title 01]",
    slug: "project-01",
    description: "[Detailed Game Description]",
    category: "[Game Category]",
    coverImage: null,
    imageAlt: "",
    role: "[Your Job Title]",
    studio: "[Studio Name]",
    engine: "[Game Engine]",
    tools: ["[Tool 01]", "[Tool 02]"],
    platforms: ["[Platform 01]", "[Platform 02]"],
    contributions: [
      { type: "text", text: "[Describe your contributions here.]" },
    ],
    criticalReception: [
      { type: "text", text: "[Awards, achievements and reception.]" },
    ],
    teamSize: "[Team Size]",
    duration: "[Development Duration]",
    releaseYear: "[Year]",
    results: "[Project Results]",
    portfolioUrl: null,
    developmentProcessUrl: null,
    featured: true,
    status: "published",
    displayOrder: 1,
  },
  {
    id: 2,
    title: "[Project Title 02]",
    slug: "project-02",
    description: "[Detailed Game Description]",
    category: "[Game Category]",
    coverImage: null,
    imageAlt: "",
    role: "[Your Job Title]",
    studio: "[Studio Name]",
    engine: "[Game Engine]",
    tools: ["[Tool 01]", "[Tool 02]"],
    platforms: ["[Platform 01]", "[Platform 02]"],
    contributions: [
      { type: "text", text: "[Describe your contributions here.]" },
    ],
    criticalReception: [
      { type: "text", text: "[Awards, achievements and reception.]" },
    ],
    teamSize: "[Team Size]",
    duration: "[Development Duration]",
    releaseYear: "[Year]",
    results: "[Project Results]",
    portfolioUrl: null,
    developmentProcessUrl: null,
    featured: true,
    status: "published",
    displayOrder: 2,
  },
  {
    id: 3,
    title: "[Project Title 03]",
    slug: "project-03",
    description: "[Detailed Game Description]",
    category: "[Game Category]",
    coverImage: null,
    imageAlt: "",
    role: "[Your Job Title]",
    studio: "[Studio Name]",
    engine: "[Game Engine]",
    tools: ["[Tool 01]", "[Tool 02]"],
    platforms: ["[Platform 01]", "[Platform 02]"],
    contributions: [
      { type: "text", text: "[Describe your contributions here.]" },
    ],
    criticalReception: [
      { type: "text", text: "[Awards, achievements and reception.]" },
    ],
    teamSize: "[Team Size]",
    duration: "[Development Duration]",
    releaseYear: "[Year]",
    results: "[Project Results]",
    portfolioUrl: null,
    developmentProcessUrl: null,
    featured: true,
    status: "published",
    displayOrder: 3,
  },
  {
    id: 4,
    title: "[Project Title 04]",
    slug: "project-04",
    description: "[Detailed Game Description]",
    category: "[Game Category]",
    coverImage: null,
    imageAlt: "",
    role: "[Your Job Title]",
    studio: "[Studio Name]",
    engine: "[Game Engine]",
    tools: ["[Tool 01]", "[Tool 02]"],
    platforms: ["[Platform 01]", "[Platform 02]"],
    contributions: [
      { type: "text", text: "[Describe your contributions here.]" },
    ],
    criticalReception: [
      { type: "text", text: "[Awards, achievements and reception.]" },
    ],
    teamSize: "[Team Size]",
    duration: "[Development Duration]",
    releaseYear: "[Year]",
    results: "[Project Results]",
    portfolioUrl: null,
    developmentProcessUrl: null,
    featured: true,
    status: "published",
    displayOrder: 4,
  },
];

// Cards, project navigation and detail routes must agree on what is public.
export function getPublishedProjects(items) {
  return items
    .filter(({ status, slug }) => status === "published" && slug?.trim())
    .sort((a, b) => a.displayOrder - b.displayOrder);
}

export const publishedProjects = getPublishedProjects(projects);
export const featuredProjects = publishedProjects.filter((project) => project.featured);

// Keep portfolio order for missing or tied edit dates.
export function getRecentProjects(items) {
  const timestamp = ({ updatedAt }) => {
    const time = Date.parse(updatedAt);
    return Number.isFinite(time) ? time : -Infinity;
  };

  return getPublishedProjects(items)
    .sort((a, b) => timestamp(b) - timestamp(a) || a.displayOrder - b.displayOrder)
    .slice(0, 5);
}
