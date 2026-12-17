# Mejiro31 Studio

## Navigation

At widths of 820px or less, open the sidebar as a modal drawer from the menu button. The optional Hide sidebar preference applies the same layout at any width and is saved in the browser. The drawer enters from the left, dims the workspace, and keeps the workspace in place. It closes with the close button, Escape, a click on the backdrop, or selection of an internal page. Honor reduced-motion preferences.

When the desktop sidebar is collapsed, keep each existing destination in a compact vertical rail. Show only icons and retain the accessible labels, tooltips, keyboard focus, and current-page highlight. On desktop, animate the sidebar width and workspace inset together when the user expands or collapses it. Switch layouts immediately at the viewport breakpoint or when the Hide sidebar preference changes. Keep the modal drawer visible while it slides out, and fade the backdrop separately. Move the current-page highlight when the selected page changes. When opening, closing, or resizing the sidebar, keep the highlight aligned with its link.

Use the Appearance settings for the system, light, and dark theme choices. Keep the sidebar button for switching between light and dark.

## Dependent settings

Place settings that apply only to a particular mode or switch immediately after their controlling field. Reveal them only for the applicable selection. Preserve their values when they close so users can switch modes without re-entering their settings.

Use the shared dependent-settings transition for both opening and closing. Closed controls are inert, and focus returns to the controlling field if a group closes while one of its controls is focused. Honor reduced-motion preferences by switching immediately.

In the Mejiro settings card, use spacing between switches and a single horizontal rule above the output controls. Place release symbols below the held-stroke count when the connected firmware supports them.

Show the RMK shortcut OS setting on the Keyboard settings page when the connected firmware supports it. Show the RMK double-tap repeat switch with the other stroke controls on the Mejiro settings page, and reveal the timing fields directly after the switch when it is on.

## Dictionary assignments

Identify a dictionary entry by both its rule kind and its stroke. Show the current assignment and the effect of saving before the user submits. List matches in other kinds as context. Offer actions to disable or restore an assignment alongside the entry they affect.

## Firmware compatibility

The Studio language determines the firmware audience. Offer a single current RMK download and show only language-matched QMK builds in the archive. Exclude all RMK test releases. Never fall back to another language. Keep flashing instructions on the page and show layout choices only for releases with separate layout files.

Use the same connect, unlock, and save actions for Vial and RMK. Use the connected firmware's capabilities to disable settings it cannot apply.
