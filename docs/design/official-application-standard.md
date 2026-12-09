# Official application design standard

## Design references
- Impeccable: https://github.com/pbakaus/impeccable and https://impeccable.style/ — critique, typography, coherent systems, accessibility and responsive audit.
- Taste: https://github.com/Leonxlnx/taste-skill — consistent art direction, layout, meaningful copy and browser-based visual review.
- Emil Kowalski: https://github.com/emilkowalski/skills — interaction polish, appropriate motion and animation review.
These are external design references, not installed runtime dependencies. Read their current skill instructions when available and review licensing and integrity before adding them to a coding-agent environment. Do not claim a skill audit was run if it was not.

## KEIC product rules
This is an official-application-style administrative SaaS, not a promotional website and not an official government deployment. The approved navy #20365E, deep navy #192E51, teal #168995 and restrained neutral surfaces remain the visual foundation. Prioritise hierarchy, legibility, restrained borders, 4–6px control radii, consistent field heights and intentional whitespace. Use aligned tables with tabular numerals, clear headings, compact navigation, meaningful icons, and data-specific visualisations. Avoid decorative gradient surfaces, excessive cards, marketing hero treatments in operational screens, stock illustrations, pill-heavy interfaces and distracting motion. Preserve a clear focus indicator, labelled inputs, keyboard operation and reduced-motion support. Motion should communicate state or spatial continuity, not delay frequent work; no decorative animation in tables, urgent review queues or repeated actions. Target WCAG 2.2 AA; test rather than assert conformance.

## Release review
Inspect desktop, tablet and mobile at representative sizes; check long institution names, large values, missing data, empty and error states, access denial, keyboard/focus, contrast and responsive overflow. Capture screenshots of actual browser renders and compare to approved reference. Map uses only authorised API geometry, scope-specific bounds, clear units and labelled missing/proxy boundaries; no misleading risk thresholds or national fallback. Data freshness and interventions have dedicated pages. Approval and consequential actions require clear status, confirmation and server success; never fake a successful state. Maintain tokens and shared components instead of isolated ad-hoc designs. Verify network/request isolation as well as visual navigation. Do not confuse visual quality with production security or accessibility certification.

## Styling implementation
Tailwind CSS v4 with the Vite plugin, shared KEIC semantic theme tokens, explicit UI source paths, no Preflight during incremental migration. New components use utilities; existing reviewed CSS is retained until migrated and tested. MapLibre's native stylesheet and specialist map styling remain exceptions. Tailwind is a consistency and maintainability choice, not an accessibility or quality guarantee. Reference: https://tailwindcss.com/docs/installation/using-vite and https://tailwindcss.com/docs/preflight.
