# Release checklist

A new account starts empty. Explore demo opens a separate, fictional universe for the current visit. The production account provider uses private Vercel storage. Every area below has a working entry point. The last column lists unfinished work from the broader design.

| Area | Available in this release | Remaining work |
| --- | --- | --- |
| Universe | Personalized greeting, time, chapter, clickable zoomable constellation of occupied domains, recent entries, customizable focus list, upcoming deadlines and due reviews | Weekly AI reviews, automatic planning around user priorities, a dashboard widget editor |
| Capture and Inbox | Preserve the original entry, approve rule-based module and field suggestions, tag, date, link sources and share a record across modules. Extract simple English study durations, concepts, learning gaps, interests, action plans, names, URLs and hashtags | Dictation, recording attachments outside Vault, multilingual extraction and automatic creation of linked sub-records |
| Genesis | Identity statements, values, relationships, beliefs, interests, life chapters, perspectives, comparison and revision review | Dedicated time-based identity snapshots and cinematic chapter explorer |
| Atlas | Concepts, books, courses, reading progress, understanding levels, questions, recall cards, study sessions and selectable review intervals | Adaptive quizzes, assessment scores, generated roadmaps and prerequisite tracking |
| Archive | Dated memories, conversations, location, people, importance, lessons and calendar | Gallery, approximate dates, anniversaries and generated autobiography |
| Timeline | Date-ordered records, calendar, time presets, date ranges, module, tag and type filters, archive and restore | Continuous zoom, era bands, mixed-media playback and life-story generation |
| Ascend | Skills, practice time, habits, evidence, milestones and prerequisite links through Nexus | Dedicated skill-tree builder, scheduled habits and recurring reminders |
| Compass | Goals, tasks, deadlines, priority, projects, action plans, dependencies, calendar and editable status board | Workload planning, recurring events, drag-and-drop scheduling and nested roadmaps |
| Nexus | Saved directed relationships, search, zoom, pan, neighborhood selection and edge editing. Connections suggests links from shared tags or words among up to 30 candidate records | Semantic similarity, automatic clustering and large network rendering |
| Horizon | Decision records, possible futures, trade-offs, assumptions, review dates and side-by-side comparison | Interactive branching timelines and structured outcome reviews |
| Mirror | Journal, gratitude entries, check-ins, personal interpretations, independent record and module permissions | Guided reflection sequences and long-term pattern analysis |
| Oracle | Search approved records and open numbered sources. An optional generation endpoint rechecks consent and limits calls | Live AI provider, semantic search, memory approval queue, persistent conversations, configurable budgets and source entailment checks |
| Vault | Encrypted upload and download, folder labels, file filtering, text and image previews, ciphertext export, local .chr recovery and idle lock | Nested folders, media streaming, automatic key rotation and independent cryptographic review |
| Legacy | Creation stages, process, contributions, portfolio entries and links | Curated portfolio publishing and an individual project retrospective export |
| Observatory | Date ranges, recorded minutes, completed plans, record types and monthly activity | Custom metrics, trends, scheduled reviews and asynchronous reports |
| Authentication | Username, password, revocable sessions, single-use recovery key, cross-device persistence, account deletion. Optional Supabase email adapter in source | Production email verification and email reset, MFA, Google login, user-facing session list |
| Data ownership | JSON, Markdown and CSV exports, transactional merge of missing records and links, save a historical revision as a new edit, separate file backups | Full account restore including version chains, scheduled encrypted backup and migration tooling |
| PWA | Manifest, install icons, public shell cache, explicitly encrypted offline drafts, unlock and manual sync, stale revision detection | Full offline restart, automatic background synchronization, field-level conflict resolution and push notifications |

## Operating boundaries

The live version uses one SQLite database per account. PostgreSQL row-level security applies to the optional Supabase deployment. The hosted service uses account isolation, server authorization and private storage. It has no independent security audit or high-volume load test. Request throttling for authentication runs per server instance. A distributed limiter, security event auditing, recovery drills and monitored quotas are priorities before opening registration to a large public audience.

The list starts at 40 records. Recall, calendar, comparisons, graph viewing and file filtering act on the loaded page. Load more to include older records. Nexus returns up to 1,200 links between loaded nodes. History shows the most recent 100 revisions per record. The hosted dashboard includes up to six upcoming or due entries. The demo and optional PostgreSQL adapter derive those dashboard reminders from loaded entries. Observatory uses aggregate queries across the selected range.

The text editor accepts up to 64,000 characters. One shared record has one main type and status. The first module supplies status options. Extended details and tags are stored with the record. Dedicated per-type SQL tables, a full rich-text editor and a general background worker are outside this release. Capture suggestions are editable English-language heuristics, and can miss context or identify the wrong text.

JSON export assembles the archive in browser memory. The Settings importer accepts a file up to 64 MB with at most 4 MB of current records and links for the hosted version, or 16 MB for Supabase. See the README for larger imports and file recovery. Storage quotas and the whole-database read and commit design limit long-term growth. Monitor usage and plan migration before reaching capacity.
