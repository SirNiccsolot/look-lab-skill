---
name: look-lab
description: Run a "look lab" for an app you're building, where every new idea is tried as an on/off switch before it ships. Covers registering ideas as switches, reading the owner's Keep / Change / Drop / Save for later marks, carrying every unsettled idea onto the next round, fixing ideas they liked without a second mark, "Today's 3" (one question at a time, at most 3 a day), pitching big ideas, checking with screenshots, the hand-off, and shipping kept ideas. Use whenever the user says "look lab", "lab", "I did the lab", "next round", "my marks", "put it in the lab", "ship what we kept", "my 3", "today's 3", or brings a new idea for how the app looks or behaves (not a pure background bug fix), even if they don't name the lab.
---

# Look lab: every new idea is a switch first

The lab is a copy of the app where each new idea is a switch the owner can turn on, try with their own data, and mark.
Nothing reaches the real app until they keep it. The lab exists to fight two problems: "too much going on" and ideas
slipping through the cracks.

## Setup (once per project)

Read `CLAUDE.md` first. If the project has no lab yet, set one up and write down where things are in `CLAUDE.md`:

| What | Default |
|---|---|
| Lab branch | `look` (the real app ships from `main` or `dev`) |
| Ideas list | `lab/ideas.json` (format below) |
| Marks | `lab/marks.json` (format below) |
| History | `docs/look-lab.md`, one section per round |
| Review queue | `docs/review-queue.md`, one line per idea that needs the owner |
| What's unsettled | `node <this skill>/scripts/unresolved.mjs` (run in the project folder) |
| Lab card | `<this skill>/lab/lab-card.js`, served by `<this skill>/lab/lab-server.mjs` |

### The lab card (what the owner uses)

The card sits bottom left on every page of the app while the lab runs. It steps through the ideas that need their
review one at a time with **‹ Back** and **Next ›**, and shows for each: what changed, their idea in their words,
what it is, when they'd use it, where it is, steps to try it, pros and cons, a **Show me** button, an On/Off switch,
and **Keep / Change / Drop / Save for later** with a note box (Change opens it). Below the arrows: "N saved for later"
and "N kept or being worked on", which open the **All ideas** list (To review, Kept or being worked on, and other
lists, each with switches and Bring back). Holding the **`** key or the Compare button shows the app with every idea off.

Set it up once per project:
1. Start the helper in the project folder, in the background:
   `node <this skill>/lab/lab-server.mjs` (port 4400; pass another port as the first argument). It serves the card,
   reads `lab/ideas.json` and saves every mark to `lab/marks.json` the moment it's clicked.
2. Add one line to the app's page **on the lab branch only**, before `</body>`:
   `<script src="http://127.0.0.1:4400/lab-card.js"></script>`. Find where the app's HTML lives (`index.html`, a layout
   template, `_document`, etc.). This line must never reach the shipping branch.
3. Tell the owner how to open the lab: start the helper and the app (offer a double-click file that starts both),
   then open the app. Write that in `CLAUDE.md`.

If the project already has its own ideas or marks files, use those and tell the script where they are
(`node unresolved.mjs <ideas.json> <marks.json>`), or adapt the script.

### Ideas file
Every field the card shows comes from here. Write every text for the owner: short, plain, in their words where
possible.
```json
{
  "round": 3,
  "shipped": ["calm-colors"],
  "ideas": [
    { "id": "calm-colors", "title": "Softer colors", "round": 1 },
    {
      "id": "big-buttons", "title": "Bigger buttons on phones", "round": 3, "area": "Home", "kind": "Change",
      "vkey": "big-buttons@3",
      "now": "Only on the home page now, as you asked.",
      "changed": "You said: \"good, but only on the home page\"",
      "his": "Jan 4: \"the buttons are too small on my phone\"",
      "what": "The main buttons are taller and easier to tap.",
      "when": "Checking the app on your phone between classes.",
      "where": "Home page, the row of buttons under the title.",
      "go": "/",
      "steps": ["Open Home on a narrow window", "Tap Add: it's easier to hit"],
      "pros": ["Fewer missed taps"],
      "cons": ["Less fits on the screen"]
    },
    { "id": "side-menu-a", "title": "Side menu, icons only", "round": 3, "group": "side-menu", "what": "…", "go": "/" },
    { "id": "old-idea", "title": "Something they said no to", "round": 1, "dropped": true }
  ]
}
```
- `title`, `what`, `where`, `go` (the page Show me opens) and `steps` for every idea. `when`, `pros` and `cons` for
  every idea that isn't a tiny change; a big idea always gets them.
- `now`: one plain line of what changed since their last mark (the card shows it first, under "What changed").
  `changed`: their note quoted ("You said: …"). `his`: their original idea in their words, with when they said it.
- `area` and `kind` are short labels the card shows ("Home", "New feature").
- `shipped`: ideas that are in the real app. `dropped`: only the owner's No sets this.
- `vkey`: the key the current version of an idea is marked under. A new version gets `<id>@<round>`, so an old mark
  doesn't count for the new version and the idea comes back to "To review".
- `group`: alternatives to compare; only one in a group is on at a time. `with`: other ideas Show me turns on too.

### Marks file
```json
{ "marks": { "big-buttons@3": { "v": "change", "note": "only on the home page", "at": "2026-01-05T10:00:00Z" } } }
```
`v` is `keep`, `change`, `drop` or `later`. The card writes this file through the helper; marks from Today's 3 go in
here too.

### Switches in code
Gate every idea so that with its switch off the app behaves exactly as shipped. The card sets these for you:
- CSS: `:root.idea-<id> .thing { … }`
- JavaScript: `window.lab?.on('<id>')`, and listen for `window.addEventListener('lab:change', …)` to redraw when a
  switch flips. In React, a small `useIdea(id)` hook that re-renders on `lab:change` keeps it tidy.
- Server code: if an idea changes the server, read the switch from a request header or query param the page sends, and
  keep it off by default.

For pictures, never flip switches in a tab the owner may be using. Open a separate headless page with
`?labhide&labset=<id>` (hides the card, turns just that idea on for that page).

## The rules (each one comes from something that went wrong)

- **New ideas go to the lab first.** Only background fixes the owner never sees skip it. A plain bug with one right
  answer is a background fix; anything where how it looks or behaves is a choice is a lab idea.
- **One lab at a time.** Never build a round in a second lab, branch or port: the owner loses track. Everything goes
  on the one lab branch.
- **Never abandon an unsettled idea** unless the owner says so. Every idea that isn't shipped and isn't dropped goes on
  the next round. Run `unresolved.mjs` before planning a round and again before committing it.
- **Show only what needs their review.** The round's main list is ideas with no mark on their current `vkey`. Kept
  ideas waiting to ship and Change ideas still being worked on go in a quiet "kept or being worked on" line. They're
  still unsettled and stay listed.
- **Save for later** (`later`) parks an idea: it leaves the main list, stays unsettled, and is never deleted. A
  parked idea keeps its `vkey` until it's brought back.
- **The lab is rolling.** Every round has three lanes: **Polish** (kept or Change ideas), **Build** (2–3 big ideas as
  working switches) and **Drafts** (2–3 bigger changes as a group of versions to flip between; the favorite becomes a
  Build next round). Never leave the lab idle.
- **Change means keep and adjust.** Apply their note to the idea they liked; don't start over.
- **They approve the finished thing in the lab.** Every Change note comes back next round finished (new `vkey`,
  `changed` quoting their words), and only their Keep sends it to ship.
- **Ask only what needs them.** If they liked an idea and the note asks for a small, clear fix, make the fix, run every
  check and look at the pictures yourself before it goes on the next round. If the note offers options, pick the
  sensible one. Only unclear notes, ideas they haven't seen, big ideas and drops go to them, and only through
  **Today's 3**. If you might have misread them, quote their exact words back ("You said: '…'").
- **Never hand them a long list.** One idea at a time, one question at a time. A long list of decisions gets "I don't
  know what I'm looking at".
- **Big ideas get a pitch:** one plain line, when they'd actually use it (a real moment in their day), one pro, one
  con, and anything to consider (cost, other devices, "too much going on"). Then build it as a working switch with a
  sensible default and let them try it, rather than describing it.
- **Secrets stay out.** Private links, keys and personal data in the app's data never go into git, logs, memory,
  screenshots sent elsewhere, or a test copy.
- **Never touch their real data or the copy they use day to day.** The lab works on its own copy of the data.

## A round, step by step

1. **Read the marks.** Read every note in full; the real asks are in the notes. Run `unresolved.mjs`.
2. **Sort, then plan.** Kept ideas wait to ship. Change ideas with a small, clear fix get rebuilt. New ideas get
   registered. Anything that needs the owner goes on `docs/review-queue.md` for Today's 3, never a batch of questions.
3. **Register ideas.** New ideas join the ideas file with `round` set. A changed idea gets a new `vkey` and `changed`
   with their words. An idea that already ships gets a **new id** for its change, never an edit of the shipped one.
   Alternatives to compare share a `group`. Fill in what the card shows (`what`, `where`, `go`, `steps`, and `when`,
   `pros`, `cons` for anything bigger than a tiny change). Bump `round`.
4. **Gate the code** (see Switches in code).
5. **Build.** Small rounds here. Big rounds: split by area into helper agents, each in its own git worktree with its own
   copy of the data and its own port, each editing only its own ideas. Merge each into the lab branch and re-run every
   check on the merged result.
6. **Check.** Type check, tests, build. Then screenshots of every touched screen at the sizes they use, light and dark
   if the app has both. Look at every picture yourself before they do: things off-screen, clipped text, overlaps.
7. **Commit** on the lab branch, only your own files.
8. **Write it down.** A round section in `docs/look-lab.md` (their notes → what changed). Then the hand-off.

## Today's 3 ("my 3" or "today's 3")

They never reread their notes; you keep every word and do the sorting.
1. Take the top of `docs/review-queue.md`: first what blocks other work, then what they're waiting to see.
2. Show **one idea at a time, at most 3 a day**: a picture of it with only that switch on, then **one plain sentence**
   of what it does and where. Big ideas add when they'd use it, one pro, one con.
3. Ask with three answers: **Yes** (keep) / **Not quite** (they say what's off = Change) / **No** (drop; only their No
   drops anything). Quote their own words if the idea came from their notes.
4. Write the answer into the marks file and take it off the queue. Never say how many are left or that anything is
   waiting.

## The hand-off

Short. One line on what's ready to ship (details go in `docs/look-lab.md`), then whatever needs them goes through
Today's 3. For an idea they try themselves: **what it is**, **where it is**, **steps to try it** (click by click). Say
what's not done or not checked. Send the key pictures. If the server changed, tell them to restart the lab.

## Shipping kept ideas

When kept ideas are ready, prepare a release and tell them in one line that an update is waiting; they decide when.
1. Kept ideas join `shipped`; their switches become always-on (or the gates are removed). Update the app's docs.
   The lab card's `<script>` line stays on the lab branch: check it isn't in what ships.
2. Bring the shipping branch's latest changes into the lab branch first. Run the type check, tests and build.
3. Get a code review of the change (another agent or a second model, read-only) and fix the real findings.
4. **Glitch check** on a copy of their data, not the real thing: every page and state at the sizes they use, looking
   for page errors, failed requests, broken images, odd text ("undefined", "NaN") and layout problems. Look yourself
   at every page a kept idea touched. Fix clear glitches as background fixes; anything where how it should look is a
   choice goes on the next round. Note what was fixed or ignored (and why) in `docs/look-lab.md`.
5. Check typing speed in the longest text field if anything touched styles: slow typing is a bug only a real user
   notices.
6. Move the change onto the shipping branch, follow the project's own release steps, and let them update.
7. Whatever they didn't keep stays on the next round.
