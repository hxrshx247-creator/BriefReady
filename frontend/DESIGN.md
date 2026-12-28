# Design rules

Swiss International Style: type size, weight, space and rules carry the hierarchy. All three
screens follow these rules.

- **Tokens** live in `src/tokens.css`. Components never write their own colours or font sizes.
- **Type**: Inter Tight for headings, Inter for the rest. Sizes 16, 20, 28, 48, 88 only.
- **Grid**: 12 columns split 5 and 7, spacing in steps of 8 (4 inside a control), corners 2px. Rows are divided by rules, never boxed. The one framed block is a contradiction.
- **Blue** is for actions and Confirmed. **Yellow** is for Unclear and nothing else. **Orange-red** frames two answers that disagree, and nothing else.
- **Status** always has a sign or a word: tick, question mark, or dashed outline. Never colour alone.
- **Your own words** are grey and step in from the left in the chat. In the brief they say "Edited by you" or "Added by you".
- **Grey**: `--divider` draws rules only. Text uses `--muted`, field edges use `--control`.
- **Motion**: 150 to 250ms, ease-out, opacity and transform. Colour fades only on highlights and hover. Off with reduced motion.
- **Landing**: the scrolling story pins only where all of it fits, and stands still, finished, with reduced motion.
- **Targets** are at least 44px high on phones. Every control shows a 2px focus ring.
- **Top bar**: plain counts, "2 confirmed, 4 unclear, 5 missing". Each leads to the first point it counts.
- **After a reply**, the changed points are listed at the top. Each turns from its old label to the new one, and the counts move with it.
- **Save as PDF** prints `PrintBrief.tsx`. It goes to the client, so it never shows the user's words as agreed.
- Fonts are served from our own site, and the CSS sits in the page, so the first paint waits for nothing else.
