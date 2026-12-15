export const domains = [
  "Genesis",
  "Atlas",
  "Archive",
  "Ascend",
  "Compass",
  "Horizon",
  "Mirror",
  "Legacy",
] as const;
export type Domain = (typeof domains)[number];
export const relations = [
  "Related to",
  "Learned from",
  "Inspired by",
  "Requires",
  "Supports",
  "Contradicts",
  "Contributed to",
  "Experienced with",
  "Part of",
  "Influenced by",
  "Led to",
];
export const catalog: Record<
  Domain,
  {
    caption: string;
    color: string;
    kinds: string[];
    fields: string[];
    states: string[];
  }
> = {
  Genesis: {
    caption: "Identity & values",
    color: "#cab58a",
    kinds: [
      "Identity statement",
      "Value",
      "Belief",
      "Relationship",
      "Manifesto",
      "Life chapter",
    ],
    fields: [
      "Life chapter",
      "People",
      "Values",
      "End date",
      "Personal definition of success",
      "Interests",
    ],
    states: ["Self-description", "Confirmed fact", "Interpretation"],
  },
  Atlas: {
    caption: "Knowledge & learning",
    color: "#a6acf9",
    kinds: [
      "Concept",
      "Book",
      "Course",
      "Article",
      "Question",
      "Flashcard",
      "Study session",
    ],
    fields: [
      "Personal explanation",
      "Concept understood",
      "Needs review",
      "Examples",
      "Application",
      "Recall question",
      "Recall answer",
      "Minutes",
      "Pages read",
      "Total pages",
      "Next review",
    ],
    states: [
      "Discovered",
      "Interested",
      "Currently learning",
      "Basic understanding",
      "Intermediate understanding",
      "Advanced understanding",
      "Demonstrated mastery",
      "Needs revision",
    ],
  },
  Archive: {
    caption: "Memories & experiences",
    color: "#88b0c7",
    kinds: [
      "Memory",
      "Experience",
      "Milestone",
      "Conversation",
      "Travel",
      "Collection",
    ],
    fields: [
      "Location",
      "People",
      "Life chapter",
      "Significance",
      "Lessons learned",
    ],
    states: ["Remembered", "Revisited"],
  },
  Ascend: {
    caption: "Skills & growth",
    color: "#86baa2",
    kinds: [
      "Skill",
      "Practice session",
      "Habit",
      "Evidence",
      "Certification",
      "Achievement",
    ],
    fields: [
      "Growth domain",
      "Competency evidence",
      "Minutes",
      "Milestone",
      "Prerequisites",
    ],
    states: ["Exploring", "Practicing", "Applied", "Demonstrated"],
  },
  Compass: {
    caption: "Goals & direction",
    color: "#cfb888",
    kinds: [
      "Goal",
      "Task",
      "Project",
      "Commitment",
      "Calendar event",
      "Milestone",
    ],
    fields: [
      "Why it matters",
      "Success criteria",
      "Priority",
      "Due date",
      "Minutes",
      "Action plan",
      "Dependencies",
    ],
    states: ["Planned", "In progress", "Complete"],
  },
  Horizon: {
    caption: "Future possibilities",
    color: "#d6a06c",
    kinds: ["Future path", "Decision", "Scenario", "Alternative"],
    fields: [
      "Motivations",
      "Assumptions",
      "Trade-offs",
      "Required skills",
      "First reversible step",
      "Expected outcome",
      "Actual outcome",
      "Revisit date",
    ],
    states: ["Considering", "Exploring", "Chosen", "Revisited"],
  },
  Mirror: {
    caption: "Thoughts & reflections",
    color: "#bb9dd4",
    kinds: ["Reflection", "Journal", "Gratitude", "Check-in", "Question"],
    fields: ["Feeling", "Prompt", "Personal interpretation", "Lessons learned"],
    states: ["Personal reflection", "Revisited"],
  },
  Legacy: {
    caption: "Creations & contributions",
    color: "#c18f85",
    kinds: [
      "Creation",
      "Design",
      "Writing",
      "Research",
      "Contribution",
      "Portfolio entry",
    ],
    fields: ["Medium", "Process", "Contribution", "Reflection"],
    states: [
      "Idea",
      "Exploration",
      "Planning",
      "Development",
      "Completion",
      "Reflection",
    ],
  },
};
export type Entity = {
  id: string;
  title: string;
  content: string;
  original: string;
  kind: string;
  modules: Domain[];
  tags: string[];
  event_date: string;
  source: string;
  details: Record<string, string>;
  ai_allowed: boolean;
  archived: boolean;
  revision: number;
  created_at: string;
  updated_at: string;
};
export type Edge = {
  id: string;
  from_id: string;
  to_id: string;
  relation: string;
};
export type Prefs = {
  name: string;
  chapter: string;
  theme: "dark" | "light";
  mirror_ai: boolean;
  dashboard: Domain[];
};
export const defaults: Prefs = {
  name: "",
  chapter: "",
  theme: "dark",
  mirror_ai: false,
  dashboard: ["Compass", "Atlas", "Archive", "Mirror"],
};
export const today = (d = new Date()) => {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
};
export function blank(module?: Domain): Entity {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    title: "",
    content: "",
    original: "",
    kind: module ? catalog[module].kinds[0] : "Note",
    modules: module ? [module] : [],
    tags: [],
    event_date: today(),
    source: "",
    details: {},
    ai_allowed: false,
    archived: false,
    revision: 0,
    created_at: now,
    updated_at: now,
  };
}
export function dateLabel(value: string) {
  return new Date(
    value.length === 10 ? value + "T12:00:00" : value,
  ).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
export function suggest(text: string): Domain[] {
  const patterns: Record<Domain, RegExp> = {
    Atlas:
      /\b(studied|study|learn\w*|read|book|concept|course|theory|gradient)\b/i,
    Ascend: /\b(practi\w*|skill|hours?|improv\w*)\b/i,
    Compass: /\b(need to|task|goal|plan|deadline|finish|tomorrow)\b/i,
    Archive:
      /\b(remember|visited|trip|met|traveled|travelled|yesterday|memory)\b/i,
    Genesis: /\b(believe|value|identity|care about|myself)\b/i,
    Horizon: /\b(might|future|what if|decision|possibility|pursue)\b/i,
    Mirror: /\b(feel|felt|reflect\w*|grateful|wonder|realiz\w*)\b/i,
    Legacy: /\b(built|created|wrote|designed|published)\b/i,
  };
  return domains.filter((m) => patterns[m].test(text));
}
export function clean(e: Entity) {
  return {
    id: e.id,
    title: e.title.trim(),
    content: e.content,
    original: e.revision ? e.original : e.content,
    kind: e.kind,
    modules: Array.from(new Set(e.modules)),
    tags: Array.from(new Set(e.tags.map((s) => s.trim()).filter(Boolean))),
    event_date: e.event_date,
    source: e.source.trim(),
    details: e.details,
    ai_allowed: e.ai_allowed,
    archived: e.archived,
  };
}
export function download(
  name: string,
  data: Blob | string,
  type = "text/plain",
) {
  const url = URL.createObjectURL(
    typeof data === "string" ? new Blob([data], { type }) : data,
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function demoRecords(): Entity[] {
  const items: [string, string, Domain[], string, string, string[]][] = [
    [
      "Thinking in systems",
      "A system is more than its individual parts. Map the feedback loops before trying to change the outcome.",
      ["Atlas"],
      "Concept",
      "Currently learning",
      ["systems", "design"],
    ],
    [
      "Build a field journal",
      "Collect sketches, observations, and short notes from weekend walks into a small printed journal.",
      ["Compass", "Legacy"],
      "Project",
      "In progress",
      ["fieldwork", "writing"],
    ],
    [
      "An evening at the observatory",
      "The clouds cleared just before dusk. Seeing Saturn through a telescope made the ordinary sky feel unfamiliar again.",
      ["Archive"],
      "Memory",
      "Remembered",
      ["astronomy"],
    ],
    [
      "Space to be curious",
      "I want to leave time for questions that have no immediate practical use.",
      ["Mirror", "Genesis"],
      "Reflection",
      "Personal reflection",
      ["curiosity"],
    ],
    [
      "Practice observational drawing",
      "Twenty minutes drawing the same leaf from three angles. The third sketch paid more attention to its edges.",
      ["Ascend"],
      "Practice session",
      "Practicing",
      ["fieldwork", "drawing"],
    ],
    [
      "A season of field research",
      "What would it look like to spend one season documenting the local landscape? Start with a single weekend walk.",
      ["Horizon"],
      "Future path",
      "Considering",
      ["fieldwork"],
    ],
    [
      "The practice of noticing",
      "A short essay about keeping a notebook on walks.",
      ["Legacy"],
      "Writing",
      "Development",
      ["writing"],
    ],
    [
      "What makes a question worth keeping?",
      "Return to this question after finishing the field journal.",
      [],
      "Question",
      "",
      ["curiosity"],
    ],
  ];
  return items.map(([title, content, modules, kind, status, tags], i) => {
    const e = blank();
    const d = new Date();
    d.setDate(d.getDate() - i);
    return {
      ...e,
      id: "00000000-0000-4000-8000-" + String(i + 1).padStart(12, "0"),
      title,
      content,
      original: content,
      modules,
      kind,
      tags,
      revision: 1,
      event_date: d.toISOString().slice(0, 10),
      ai_allowed: !modules.includes("Mirror"),
      details: {
        Status: status,
        ...(i === 4 ? { Minutes: "20" } : {}),
      } as Record<string, string>,
    };
  });
}
export function demoEdges(rows: Entity[]): Edge[] {
  return [
    [0, 1, "Inspired by"],
    [1, 6, "Led to"],
    [2, 3, "Inspired by"],
    [5, 4, "Requires"],
  ].map(([a, b, r]) => ({
    id: crypto.randomUUID(),
    from_id: rows[Number(a)].id,
    to_id: rows[Number(b)].id,
    relation: String(r),
  }));
}
