# Portal design notes

## Design direction

The portal uses deep ocean teal for primary actions and identity panels, pale slate for the workspace background, and white for readable content surfaces. Mint highlights selected items and positive states. Amber identifies pending decisions and coral identifies destructive actions. Status text accompanies color.

The patient workspace prioritizes record discovery and sharing decisions. The doctor and hospital workspaces prioritize patient lookup, scope and duration selection, and request tracking. Navigation stays consistent across roles, with a collapsible menu on smaller screens.

## Research and rationale

- [AHRQ patient portal research](https://digital.ahrq.gov/ahrq-funded-projects/improving-healthcare-quality-user-centric-patient-portals) informed the patient-centered grouping and plain-language actions.
- [ONC patient engagement playbook](https://playbook.healthit.gov/playbook/pe/infographic-process/) informed the emphasis on understandable record access steps.
- [Carbon dashboard guidance](https://www.carbondesignsystem.com/building-blocks/data-visualization/dashboards) informed prioritization of key tasks and summaries.
- [USWDS form controls](https://designsystem.digital.gov/components/form-controls/) informed visible labels and grouped choices.
- [W3C focus visible](https://www.w3.org/WAI/WCAG22/Understanding/focus-visible) informed keyboard focus styling.

These references informed design decisions. The prototype has not undergone a formal accessibility audit or user study.

## Integration

The visual redesign preserves the existing component inputs and demo callbacks. Real authentication, record retrieval, consent verification, QR sessions and uploads require the backend integration described in [INTEGRATION.md](INTEGRATION.md). All current data is fictional.
