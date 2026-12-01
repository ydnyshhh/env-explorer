# Environment Explorer design

The reference is the Vercel Geist introduction and its official foundations and component documentation. The rendered reference was inspected in the desktop browser on 1 December 2026. Its dark theme uses a compact utility bar, restrained separators, clear sidebar states and a low-elevation hierarchy. The workspace applies these principles to research navigation and evidence. [Introduction](https://vercel.com/geist/introduction)

## Foundations

| Role | Light | Dark |
| --- | --- | --- |
| Workspace | #fafafa | #09090b |
| Primary surface | #ffffff | #111113 |
| Secondary surface | #f5f5f5 | #18181b |
| Foreground | #171717 | #ededed |
| Secondary text | #666666 | #a1a1aa |
| Divider | #e5e5e5 | #27272a |

The palette values come from the supplied brief. Geist's role guidance determines default, hover, active, border and text treatments. Accent colors identify selection, state and chart series. [Color roles](https://vercel.com/geist/colors)

Geist Sans is the primary face. Geist Mono is used for metrics, source identifiers, code and key hints. The page heading is 28 px, section headings are 16–18 px and UI copy is 13–14 px. Use a four-pixel spacing scale and six-pixel radius for everyday controls and surfaces. These dimensions adapt the documented Geist styles to a dense workspace. [Typography](https://vercel.com/geist/typography) · [Fonts](https://vercel.com/font) · [Materials](https://vercel.com/geist/materials)

## Workspace

- The full-width 56 px bar carries identity, breadcrumbs and global controls. The 232 px project sidebar expands groups and can collapse to an icon rail. On smaller screens it becomes a focus-managed drawer.
- Compact page headers sit above evidence counts and dense resource tables. A single divider separates rows. Tables use semantic headers. Scrollable detail areas have scoped overflow. [Table](https://vercel.com/geist/table)
- The command palette opens through the search control or Cmd/Ctrl+K and searches navigation, environments, tasks, runs, studies and datasets. Arrow keys move the selection, Enter opens it, and Escape restores focus. [Command menu](https://vercel.com/geist/command-menu)
- Architecture walkthroughs put the component index, flow diagram and inspector side by side where width permits. Components, phases and selected edges signal state. Data-flow packets move only during playback. The inspector and event detail use keyboard-operable splitters. Reduced motion suppresses packet and surface animations.
- The capability matrix uses neutral, text-labelled status marks and a scrollable semantic table. Its evidence inspector shows provenance for the selected cell. Task anatomy uses five labelled stages, a selected-stage inspector and separate documented and recorded evidence labels.
- Quality reports put the scope filters and evidence kind above the checks. The selected check reveals its method, population and source. The kit table makes the file owner, bytes and digest inspectable before download. Progress and errors announce through status and alert regions. Reproduction steps use selectable, copyable text and keep observed receipts beside the expected output.
- Technical blocks use the mono face and a copy action. Structured JSON can expand and collapse with standard disclosures. Themes are explicit light, dark or system choices and persist in the browser. [Theme switcher](https://vercel.com/geist/theme-switcher)

The explorer uses its own visual identity, Lucide icons and research content. No imagery or brand assets are reused from the reference. The rendered reference capture was used for inspection.
