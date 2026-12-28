/** A short copy of the server's risky phrases (backend/app/phrases.py), for the try-it box on the landing page only.
 *  Reviews always use the server's full list. */
const RISKY: [string, string][] = [
  ["kal", "Can mean yesterday or tomorrow. Ask for a date."],
  ["parso+n?", "Can mean two days ago or two days from now. Ask for a date."],
  ["jaldi|asap|quick(?:ly)?|soon|urgent(?:ly)?|fast", "Not a date. Ask for one."],
  ["dekhte hain?|dekhenge|dekh lenge|we['’]?ll see", "Means “we’ll see”. It does not settle anything."],
  ["sochte hain?|sochenge", "Means “we’ll think about it”. It does not settle anything."],
  ["baad (?:mein|me)|later", "Means “later”, with no date and no yes."],
  ["shaya+d|maybe", "Means “maybe”. It is not a yes."],
  ["simple(?: s[ai])?", "Does not say what to leave out."],
  ["modern|professional|premium|nice looking|good looking", "Means something different to each person. Ask for an example."],
  ["like (?:zomato|swiggy|amazon|flipkart|instagram)|(?:zomato|swiggy|amazon|flipkart|instagram) jais[ai]", "Could mean the look, or everything that site can do. Ask which part."],
];

export interface Piece {
  text: string;
  /** Why the phrase is risky, when it is. */
  meaning?: string;
}

export function spotPhrases(text: string): Piece[] {
  const any = new RegExp(`\\b(?:${RISKY.map(([p]) => p).join("|")})\\b`, "gi");
  const pieces: Piece[] = [];
  let end = 0;
  for (const hit of text.matchAll(any)) {
    if (hit.index > end) pieces.push({ text: text.slice(end, hit.index) });
    pieces.push({ text: hit[0], meaning: RISKY.find(([p]) => new RegExp(`^(?:${p})$`, "i").test(hit[0]))?.[1] });
    end = hit.index + hit[0].length;
  }
  if (end < text.length) pieces.push({ text: text.slice(end) });
  return pieces;
}
