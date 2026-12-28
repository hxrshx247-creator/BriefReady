# BriefReady design rules

Swiss grid, one typeface, and colour that always means something. The idea: a brief is only as good as the words behind it, so every decision shows its source.

## The system

- **Source numbers.** Every message has one: M1, M2 in the chat, R1 in a reply. The brief cites the same number.
- **Decision numbers.** The six decisions are 1 to 6 everywhere: the large blocks, the squares in the top bar, the squares on each message and under each question.
- **The line.** On laptops, selecting a point draws a line from the client's message to the decision. It stays in the gutter and never crosses text.

## Colour

| Colour | Meaning |
| --- | --- |
| Cobalt `#4563E9` | Confirmed, or the main action |
| Yellow `#F5D76E` | Unclear |
| Dashed outline | Missing, or a step still to do |
| Coral `#F06B4F` | Ask the client: the questions band, and what a reply changed |
| Violet `#8A6BE8` | Not the client's words: the freelancer's messages and the user's edits |
| Pale blue `#E8ECFC` | Selected |
| Paper and white | The chat sits on paper, the brief is the white sheet |

Status always has a word or a sign as well as a colour. Coral carries only large text. Violet carries none.

## Type (Anek Latin)

| Use | Size |
| --- | --- |
| Landing headline | Up to 136 px, 40 px on phones. Nothing else is this large |
| Decision number | 96 px, 40 px on phones |
| Questions heading | 40 px, 28 px on phones |
| Screen title | 28/36 |
| Section title, question | 20/28 |
| Body | 16/24 |
| Status, notes | 14/20 |
| Sources and times | 13/18 |

## Components

- Square corners. No shadows, gradients or cards. Separate things with a rule, a field of colour or space.
- One filled button for the main action, outlined for the next most useful, plain text for the rest.
- 12 columns, 1200 px wide, split 5/7 in review and 8/4 in setup. Colour fields may run to the window edge.
- Touch targets are at least 44 px. Text in fields is 16 px.

## Motion

Nothing takes longer than 200 ms, and nothing moves text on selection. The line draws and the highlight sweeps in 180 ms, status colours change in 200 ms. With reduced motion everything is instant.
