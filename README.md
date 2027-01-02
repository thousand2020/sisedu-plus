<h1 align="center">
  <img src="assets/readme-banner.svg" alt="sisedu plus — games, dark mode, youtube, profile pictures, themes, more" width="1076">
</h1>

<p align="center">
  An unofficial proxy for the SIS Education school portal with dark mode, games, and YouTube.
</p>

<p align="center">
  <a href="#get-started">Get started</a> ·
  <a href="#games">Games</a> ·
  <a href="#privacy">Privacy</a> ·
  <a href="#faq">FAQ</a> ·
  <a href="CONTRIBUTING.md">Contribute</a>
</p>

## Get started

**Your school username, password, and session cookies pass through the proxy** when you sign in. Only sign in if you trust the host. [Read about privacy](#privacy).

- **School portal** — [Open sisedu-plus](https://sisedu-plus.thousandguy.fyi) and sign in with your school account and password.
- **Password** — [Set or update your password](https://www.sisedu.org/settings/update-password) on the official SIS Education website.

If the main site on Cloudflare is unavailable, try the [Render fallback](https://sisedu-plus.onrender.com). Sign-in sessions and game rooms are separate on each host.

## Hide names on your screen

Open **Sisedu Plus settings** and select **Developer options** at the bottom right. Hide your name, other people's names, class names and codes, or teacher names separately. **Hide all names** turns on all four switches. **Show all names** restores the original text.

**Profile picture passthrough** keeps pictures visible when names are hidden. Initials stay hidden. This switch starts off and works independently of **Hide all names**.

Your browser remembers the switches. It assigns numbers to distinct names on the page and resets the numbers on reload. People with identical names may share an alias. This only changes your view. Check messages, images, files and form fields before sharing your screen.

## Profile picture

Open **Settings → Sisedu Plus settings → Profile picture** and choose a JPEG, PNG or WebP file up to 8 MB. Drag the picture or use the sliders to adjust the crop. Choose **Save picture** and then **Keep**. **Use initials** removes the saved picture.

Your saved picture appears in the top bar, sidebar, discussion composer and your own comments and replies, even with sharing off. It leaves your school account unchanged. The browser stores a reduced copy of the full picture and the crop on this site. Anyone using the same browser profile on this site can see it and adjust the crop.

**Share crop** sends a 72 × 72 copy to Sisedu Plus for official class chat and discussions. Other signed-in Plus users who know your account ID can retrieve it. Open each discussion after sharing so Plus can link your comments and replies. The school site stays unchanged. Student chat has its own sharing switch.

Both hosts use the same Cloudflare storage. Plus verifies your session with the portal and stores the cropped pixels and keyed identifiers for your account and linked posts. **Stop sharing** deletes those records. Open pages may keep showing the picture until refreshed. **Use initials** only removes the local copy.

## Themes

Open **Settings → Sisedu Plus settings → Installed themes**. Use the switch on a card to turn a theme on or off. Search by name, author or description, or filter by source and whether the theme is enabled.

Choose **Blue**, **Green** or **Red** to replace orange accents while keeping the usual light or dark backgrounds. Switching between these three turns off the previous accent. Turn the active accent off to restore orange.

Click the gear to edit, export or share a theme. **New theme** opens a blank editor. **Import CSS** opens a file for review. Choose **Save theme** to keep your changes. The cards show `@author` and `@description` from the first CSS comment if present.

In the theme editor, expand **Write a theme with an AI assistant**. Choose **Copy prompt** and paste it into your assistant with your design preferences. Copy its reply and choose **Paste CSS**. Check the name and CSS before saving. If your browser blocks clipboard access, copy the selected prompt or paste directly into the CSS field.

When you change dark mode, UI scale or an active theme, choose **Keep** within 15 seconds. **Revert** and **Escape** restore the previous display immediately. If a saved theme hides the controls, [open settings with themes off](https://sisedu-plus.thousandguy.fyi/settings?sisedu-plus=1&themes=off) and choose **Turn off all themes**. This keeps your files.

Themes apply to the portal and the games catalog. Login and password pages skip them. The catalog passes solid palette colors to supported local games, including the Lichess board, Chogan games, puzzles and Student Chat. Game frames receive no theme CSS. Artwork, canvas graphics and third-party embeds keep their own colors. You can enable several themes at once. The browser loads them in the order you added them.

Use `--plus-raised` for the active sidebar item and term selector. Set `--plus-highlight` to give them a separate background. `--plus-accent` colors switches, initials and notification badges. For solid colors, the editor checks text contrast against `--plus-surface` and adjusts hard-to-read text during display. Your CSS file stays unchanged. The Keep and Revert buttons keep their own colors.

**Export CSS** downloads the current draft as a `.theme.css` file. Keep it with your dotfiles or import it in another browser. Themes live in local storage for this browser profile and host. Clearing site data removes them.

For example, save this as `lavender.theme.css`. The first two rules set separate light and dark palettes for the portal and game catalog. The last changes the game cards in both modes.

```css
/* @name Lavender */
:root:not(.plus-dark) {
    --plus-page: #eee8fc;
    --plus-surface: #fcfaff;
    --plus-accent: #64409b;
}

:root.plus-dark {
    --plus-page: #171326;
    --plus-surface: #28203c;
    --plus-accent: #d6bcff;
}

#game-results button {
    border-radius: 1rem;
    border-color: #9773c9;
}
```

Only use CSS you trust. A theme can hide controls or change what a page appears to say. Each file can contain up to 65,536 characters. The editor blocks imports, resource functions such as `url()`, font downloads and CSS escapes. Themes written for Discord use different selectors.

### Share a theme

Under **Installed themes**, open **Browse theme catalog** to search built-in and community themes. Choose **Review CSS** to open a copy in the editor. Reading a theme leaves your current display alone.

To publish, write or import your CSS, then open **Share this theme**. Check the name and CSS for personal information, including comments. Enter the five digits from the image or audio and choose **Publish to catalog**. Both the name and CSS become public. Each code works once and expires after three minutes. The site generates and checks the code itself.

The primary site and Render share one public catalog. Drafts and unpublish keys stay on the site you used. To remove your upload, open the catalog on that site in the same browser profile and choose **Unpublish**. Clearing site data removes your unpublish key. Removing an upload leaves other people’s saved copies intact.

## Browser verification

When [Techaro Anubis](integrations/anubis/README.md) is enabled, new visitors complete an automatic JavaScript check before opening the portal or games catalog. A signed browser cookie lasts four hours from the last recorded activity. Activity updates are limited to once every five minutes. An idle tab does not keep the visit alive. After expiry, the next page navigation can ask for verification again. This does not log you out of school.

## Games

Open the catalog directly or choose **Games** in the editor settings. Select **Browse games** to close a game and return to the catalog. You can also open instructions and credits there.

Browse the full list below the search box, or combine a category with **Singleplayer** or **Multiplayer**. Games with both modes appear under either filter. Choose **All** and **Extras** for chat, YouTube, and chess broadcasts. Search by title or category, or type **Chogan** to browse 144 locally hosted games. The collection includes board games, cards, puzzles, and arcade games. Chogan games save supported progress, scores, achievements, and preferences in this browser on this site. Reopen the game to resume. Restart reloads the game with its saved data. Use the game’s own new game control to start over. Use **Credits** for the source revision, MIT license, font licenses, and sound credits.

The catalog keeps the existing versions of 15 overlapping games. To refresh the local collection, run `node scripts/import-chogan.cjs /path/to/chogan` with a clean [Chogan checkout](https://github.com/choganhq/chogan). The imported files are served directly without a build step.

### Quenq games on localhost

Open `http://localhost:3000/games`, choose **Experimental**, and search for **Quenq** to see the 11 game entries. Each runs in a third-party frame when selected. Quenq restricts which sites can display its players, so the catalog hides them on the public Worker, Render, and numeric loopback addresses. San Andreas and Project I.G.I. may need cross-origin isolation. No Quenq utilities, simulators, or prank pages are included.

For Minecraft, use **Try Eaglercraft 1.8** if Quenq stalls. The browser cannot reliably detect failures inside a third-party frame. On public hosts, search for **Minecraft** to launch Eaglercraft directly. The two providers do not share saves.

### EasyFun cloud games

Choose **Experimental** in `/games` to see all 16 EasyFun cloud games. Search by title or genre within that category. Select a game to load its third-party player. Guest trials can have queues and time limits. Some games require a separate account, and guest progress may be lost.

**Fortnite** starts on EasyFun. **Try CloudMoon** switches providers in the same player and ends the current session. Use an existing CloudMoon account with email and password enabled. First-time signup requires Google or Apple, whose popups are blocked in the frame. Streaming limits may apply.

### Student chat

Choose **Student chat**, then select **Chatroom A** through **Chatroom F**. Select **Copy link** to share a room. Opening a link such as `/games/#chat=A` joins that public room automatically. Each room holds up to 24 people. Select **Leave** to switch rooms. Other participants stay connected.

**Anyone can join.** School accounts aren’t verified. Keep personal information private. Open the participant list to mute someone. Each public room keeps its latest 100 saved posts, including invites and attachments, even when empty. Older posts and their files drop out as new posts arrive. Earlier invites may lead to rooms that have closed. Messages, invites and files show the server’s send time in your local time zone. Posts saved before timestamps were added show “Earlier”.

**Show my picture** starts off in each room. This browser remembers your choice separately for each room, even after a refresh or restart. When enabled, anyone in the room can see your picture. Saved posts keep a 20 × 20 thumbnail until the post leaves the room’s 100-post history. Turning sharing off, changing your crop or removing your local picture stops sharing on future posts. Guest numbers still change when you reconnect.

Turn on **Disappearing messages** at the top before sending to skip history for your own messages, invites and attachments. Only people already in the room receive them. Chat removes them after five minutes. Recipients can still save copies. The toggle starts off in a new chat frame.

**Game invites.** Create an online room in DelCard, Connect Four, WebRacing, Sketch Relay or Odd One In. Select **Invite players**, pick the public chatroom your friends are already in, check the room code and select **Send invite**. **Back to game** leaves chat and keeps the game running. You can also enter a code manually with **+ → Invite to game** in the message bar. Anyone present can join from the message while the room is open. DelCard prompts for a nickname.

**Attachments.** Choose **+ → Attach file**, select a file and press **Share file**. UTF-8 TXT files are limited to 16 KiB. PNG and JPEG files up to 5 MiB are resized locally to at most 192 pixels per side and 27,648 pixels total. Recipients can save a new TXT or PNG copy. Anyone in the chatroom can keep a copy.

Both servers relay only validated text or bounded RGBA pixels over the live socket. Original image containers, metadata and filenames are discarded. Chat displays text literally and draws pixels on a canvas. Saved attachments load on demand for late joiners. Cloudflare stores each room in its existing SQLite Durable Object. Express uses separate local SQLite files outside the public directory. Render’s ephemeral disk can lose history on restart or redeploy. Attachments are limited to one per sender every 10 seconds and one every two seconds across connected senders in a room.

### Play with friends

For Connect Four, DelCard, WebRacing, Sketch Relay, and Odd One In, **everyone must use the same host**. You can play on different networks. Share the room code only with people you want to invite.

- **Sketch Relay and Odd One In** support 2–8 players. Choose the same game, create a room, and share the six-character code. The host’s browser keeps answers and drawings in memory. Leaving mid-game resets the round. Closing the host’s game ends the room.
- **Jinxed.party** runs on separate servers. Under **Party rooms**, choose **Jinxed.party · Original · Guest play**. Enter a nickname, create a room, and share its code. Choose **Code only** to restrict access. Guest play excludes sign-in and payments.

### YouTube

Choose **YouTube · Browse and play** to see recent uploads from ten channels.

- Search the starting grid or, if you see **Search across YouTube**, the full catalog.
- **Play a specific video** by pasting its link or entering its 11-character ID and selecting **Play ID**.
- **Return to your results** with **‹ Videos**.

### Touch controls and solo games

- **Drift n Nitro** and **Flip Duel** support touch controls.
- **Open Golf** shows a preview as you drag back from the ball. Release to shoot.
- **Chess** offers two local bots, Casual and Tactical. The daily puzzle, Lichess TV, and blitz replay use Lichess.
- [Simon Tatham’s 40 puzzles](https://www.chiark.greenend.org.uk/~sgtatham/puzzles/) run locally using files served by the site.

## Privacy

### School account

The proxy forwards your credentials and session cookies to the school portal. The proxy code doesn’t log or store them. Render and Cloudflare may retain basic request logs.

The default verifier runs on the site. An optional separate Anubis service receives challenge data, the browser user agent and a network address. It does not receive school credentials, portal cookies or the destination URL. The browser sends an empty activity request without key values or pointer coordinates.

### Feedback

In **Sisedu plus Settings**, select **Report an issue or suggest an improvement**. Choose **Issue** or **Suggestion**, describe it, and select **Send feedback**. The site stores your message, category, time, and a random submission ID in a private maintainer inbox until deleted. Maintainers can sync these entries to a private Google Sheet. Sheet copies remain until separately deleted. Leave out credentials and student information.

### Chogan saves

The catalog stores saves in local storage under `sisedu-plus:chogan:`. Each isolated game receives only its own entries and shared Chogan settings and statistics. Saves stay on this device and are shared by anyone using the same browser profile on the same site. Clearing site data removes them. Private browsing or storage limits can prevent saves from lasting.

### Game rooms

Game rooms relay moves, drawings, answers and DelCard nicknames without saving them to a database. Student chat has separate public history as described above. Jinxed runs its own servers and receives nicknames and answers. Closing or restarting the Jinxed player clears its temporary guest storage.

### External services

- **YouTube** supplies thumbnails. When YouTube search is configured, the server sends queries and selected video IDs to Google and checks video status before playback. Requests may appear in hosting logs. The privacy-enhanced player receives the site origin and video ID. Playback starts only after you interact with the player.
- **[Lichess](https://lichess.org/api)** receives requests directly from your browser when you select an online chess feature. These requests omit cookies and the page address.
- **Embedded games** from Web Dashers, TwoPlayerGames, skribbl.io, MooMoo.io, Krunker, Neal.fun, HTMLGames, and GameMonetize load only when selected. Providers may collect data and serve ads. The game frames block popups and top-level navigation.

## FAQ

### Is sisedu-plus an official school service?

No. The school does not endorse or operate this independent project. Use the proxy at your own risk.

### Why is the first page load slow?

Render’s free instance can take a moment to wake up after being idle. The first request on Cloudflare Workers can also take longer. If later requests stay slow, [report the issue](CONTRIBUTING.md#report-an-issue).

### Can I sign in with Google?

No. The proxy only supports signing in with your school account and password.

## Local development and tests

Use Node.js 22.13 or later with built-in SQLite enabled. Run `npm test` from the repository root. The [local setup guide](CONTRIBUTING.md#run-locally) covers both servers and how to check them.

## Deploy the Cloudflare Worker

Follow the [deployment steps](CONTRIBUTING.md#deploy-the-cloudflare-worker) and optionally [configure YouTube search](CONTRIBUTING.md#configure-youtube-search). **Deployments can disconnect active rooms.**

## Contributing

[Report a problem](https://github.com/thousand2020/sisedu-plus/issues) or [submit a pull request](CONTRIBUTING.md#submit-a-pull-request). Parts of the code and documentation were written with AI assistance from Claude and Codex.

## Legal

The proxy retrieves portal pages on request. This repository contains no copies of the official school portal’s website files.

Released under the [MIT License](LICENSE) and provided as is, without warranty.
