# Docs

## Using VidTSX Studio

- [Release notes](release-notes/)
- [The render box](render-box/README.md): the local API, the MCP server and the Claude Code hook
- [Editing a Studio project from outside the app](studio-outside-editing.md)

## Making content for it

- [Skills](SKILLS.md)
- [Agent packages](AGENT_PACKAGE_SPEC.md) (`.vidtsxagent`), with a [starter](examples/agent-starter/)
- [Flow packages](FLOW_PACKAGE_SPEC.md) (`.vidtsxflow`), with a [starter](examples/flow-starter/)

## Working on the code

- [PLAN.md](../PLAN.md): architecture and settled decisions
- [UI_SPEC.md](../UI_SPEC.md): visual design and wording rules
- [CONTRIBUTING.md](../CONTRIBUTING.md): setup, checks and house rules
- [Setup problems and fixes](dev-setup-issues.md)
- [Driving the app from a script](ui-automation-cdp.md), and [the Flows screens](flows-ui-automation.md)

## Design docs

These record why a part works the way it does, and code comments point to their sections. They
were written while the part was being built, so treat the code as the truth where they differ.

**Studio**

- [Overview](studio/PLAN.md)
- [TSX builder](studio/TSX_BUILDER_DESIGN.md), [TSX shots](studio/TSX_SHOTS_DESIGN.md), [shot quality](studio/SHOT_QUALITY_DESIGN.md)
- [Captions](studio/CAPTIONS_DESIGN.md), [transitions](studio/TRANSITIONS_DESIGN.md)
- [Content packs](studio/PACKS_DESIGN.md), [filter packs](studio/FILTER_PACKS_DESIGN.md), [transition packs](studio/TRANSITION_PACKS_DESIGN.md)
- [Asset library](studio/ASSET_LIBRARY_DESIGN.md), [library search](studio/LIBRARY_SEARCH_DESIGN.md), [library folder](studio/LIBRARY_FOLDER_DESIGN.md)
- [Assistant timeline read](studio/ASSISTANT_TIMELINE_DESIGN.md), [agent memory](studio/AGENT_MEMORY_DESIGN.md), [decision models](studio/DECISION_MODELS_DESIGN.md)
- [Export options](studio/EXPORT_OUTPUT_OPTIONS_PLAN.md)

**Preview and export**

- [Preview and render architecture](PREVIEW_ARCHITECTURE.md), [its measurements](PREVIEW_TESTS_PLAN.md)
- [Export engines](export-engines-plan.md), [checking them on Intel and AMD](export-engines-qsv-amf-runbook.md)
- [Hardware video encoding on Windows](hardware-video-encoding-windows.md)

**AI and models**

- [AI Models screen](ai-models-redesign.md), [video providers](video-providers-plan.md), [LLM effort setting](llm-engine-effort-migration.md)
- [Local image models](local-image-models-redesign.md), [AI runtime](ai-runtime-implementation-plan.md), [local Python runtime](local-python-runtime-plan.md)
- [Content safety](CONTENT_SAFETY_DESIGN.md)

**Other parts**

- [Agents](agents-plan.md), [flows](flows-plan.md), [templates](templates-plan.md)
- [TSX Creator](tsx-generator-architecture.md), [auto-update](auto-update-plan.md)

## Paths that start with `internal/`

Some comments and docs cite a file under `internal/`. Those are the maintainer's private work logs
and plans. They are not in this repository, and you do not need them to build, test or change
the app. Paths under `.vidtsx-temp/` are measurements kept on the machine that ran them.
