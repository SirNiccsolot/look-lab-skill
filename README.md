# look-lab

A [Claude Code](https://claude.com/claude-code) skill for trying new app ideas safely. Every new idea for how your
app looks or behaves becomes an on/off switch in a lab copy of the app. You try it, mark it **Keep**, **Change**,
**Drop** or **Save for later**, and only what you keep ships.

It comes with a **lab card** that sits in the corner of your app while you try ideas. Step through the ideas with
‹ Back and Next ›. Each one shows what changed, your idea in your words, what it is, where it is, steps to try it,
and pros and cons. Mark it **Keep / Change / Drop / Save for later**, add a note, and flip it on or off. Ideas you
kept, and ones Claude is still changing, wait in their own line so nothing gets lost. Hold the **`** key to compare
with the app as it is today.

What it does for you:
- **Nothing slips through the cracks.** An idea you haven't settled stays in the lab until you say no.
- **No long lists.** Claude asks about one idea at a time, at most 3 a day ("Today's 3").
- **Change means fix it, not start over.** Your note gets applied to the idea you liked.
- **You see the finished thing before it ships.** Claude checks it with screenshots first.

## Install

Copy the `skills/look-lab` folder into your Claude Code skills folder:

```bash
git clone https://github.com/SirNiccsolot/look-lab-skill.git
mkdir -p ~/.claude/skills
cp -R look-lab-skill/skills/look-lab ~/.claude/skills/
```

On Windows, copy it to `C:\Users\<you>\.claude\skills\look-lab`.

To use it in only one project, copy it to that project's `.claude/skills/` folder instead.

## Use

In a Claude Code chat inside your app's folder, say **"set up a look lab"**. Claude makes a lab branch, an ideas
list and a marks file, adds the lab card to your app (on the lab branch only), and writes how to open the lab in
your `CLAUDE.md`.

To open the lab, run the small helper in your app's folder, then start your app as usual:

```bash
node ~/.claude/skills/look-lab/lab/lab-server.mjs
```

The helper only runs on your own computer. It shows the card and saves your marks to `lab/marks.json`, so Claude
can read them. The card works with any web app (React, Vue, Svelte, plain HTML…).

After that:

- Bring an idea ("put it in the lab: bigger buttons on phones").
- Go through the card, mark each idea, then tell Claude **"I did the lab"**.
- Say **"my 3"** to go through what needs you, one at a time.
- Say **"ship what we kept"** when you want an update.

To see every idea that isn't settled yet:

```bash
node ~/.claude/skills/look-lab/scripts/unresolved.mjs
```

The script needs [Node.js](https://nodejs.org) 18 or later.

## License

MIT
