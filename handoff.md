# Sisedu Plus handoff

Updated January 2, 2027.

## Developer options

- Open the link at the bottom right of Sisedu Plus settings. Four switches hide your name, other people's names, classes and teachers. Hide all names and Show all names control those four switches together.
- Profile picture passthrough defaults to off. Enabling it shows pictures while masked initials stay hidden. The name buttons leave this choice alone.
- public/privacy.js watches portal updates and restores the latest text when masking stops. Only the switches persist in local storage. Aliases reset on reload. Identical names may share an alias. This changes the local display only. Review free text, images, files and editable fields before sharing a screen.
- The staged snapshot passed 82 Node tests (87 in the working tree), lint, syntax checks, Express and Worker route checks, and Firefox with synthetic portal data. Live signed-in masking and production deployment remain unverified. The user will restart localhost.
- Keep unrelated local changes to security, feedback, rooms, documentation and banner assets separate.

## Earlier work

- Student Chat supports room links, invites, attachments and timestamps. Each room keeps up to 100 saved messages, including opt-in picture crops. Disappearing posts stay out of history. Picture preferences persist per browser and room.
- Official discussion pictures use Community storage and the theme relay secret. Authors may need to reopen discussions to link comments. Live signed-in verification remains open.
- Themes include accent presets, a copyable prompt and support for local game palettes. Express streamed downloads no longer accumulate duplicate close listeners in the local reproduction.
- Cloudflare Workers is primary and Render is the fallback. Both use the Anubis browser challenge with independent signing secrets. Earlier live checks covered first visits and activity renewal.
- The feedback sheet sync was tested with mocks. Google authorization and live sync remain unverified.
