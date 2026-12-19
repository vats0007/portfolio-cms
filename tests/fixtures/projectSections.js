// Temporary case-study content. A project's own sections array replaces these defaults.
// Array order controls reading order. Set visible: false to omit an individual section.
export function getProjectSections(project) {
  return project.sections ?? [
    {
      id: "overview",
      heading: "Overview",
      pair: "work",
      body: "[Describe the game, its audience and the goals of the project.]",
    },
    {
      id: "contributions",
      heading: "My Contributions",
      pair: "work",
      body: project.contributions,
      items: [
        { id: "feature", title: "[Feature]", body: "[Describe what you built.]" },
        { id: "impact", title: "[Impact]", body: "[Explain what changed for players or the team.]" },
      ],
    },
    {
      id: "development-process",
      heading: "Development Process",
      steps: [
        {
          id: "prototype",
          title: "[Early prototype]",
          body: "[Explain the first design question and how you tested it.]",
          media: { placeholder: "[Prototype artwork]" },
        },
        {
          id: "iteration",
          title: "[Iteration]",
          body: "[Describe what you learned from playtesting and how the design evolved.]",
          media: { placeholder: "[Development footage]" },
        },
      ],
    },
    {
      id: "technical",
      heading: "Technical Breakdown",
      pair: "engineering",
      body: "[Explain a system, its implementation and the technical tradeoffs.]",
    },
    {
      id: "challenges",
      heading: "Challenges & Solutions",
      pair: "engineering",
      body: "[Describe a constraint, the options you considered and your solution.]",
    },
    {
      id: "gallery",
      heading: "Gallery",
      media: [
        { id: "panorama", layout: "wide", placeholder: "[Panoramic artwork]" },
        { id: "gameplay", placeholder: "[Gameplay screenshot]" },
        { id: "detail", placeholder: "[Detail screenshot]" },
      ],
    },
    {
      id: "results",
      heading: "Results & Achievements",
      pair: "outcome",
      body: project.results,
      paragraphs: [project.criticalReception],
    },
    {
      id: "links",
      heading: "External Links",
      pair: "outcome",
      links: project.externalLinks ?? [
        { id: "build", label: "[Playable build]" },
        { id: "trailer", label: "[Gameplay video]" },
      ],
    },
  ];
}
