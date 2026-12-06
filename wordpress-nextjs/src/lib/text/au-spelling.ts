/*
  Australian spelling for generated copy.

  The OpenAI prompt already asks for Australian English, but the model still
  slips into US spelling ("traveled", "color"), and older answers sit in the
  cache. Fixing it at display time covers both. Whole words only, and the
  original capitalisation is kept ("Traveled" → "Travelled").
*/

const US_TO_AU: Record<string, string> = {
  traveled: "travelled",
  traveling: "travelling",
  traveler: "traveller",
  travelers: "travellers",
  color: "colour",
  colors: "colours",
  colored: "coloured",
  favorite: "favourite",
  favorites: "favourites",
  center: "centre",
  centers: "centres",
  tire: "tyre",
  tires: "tyres",
  aluminum: "aluminium",
  liter: "litre",
  liters: "litres",
  kilometer: "kilometre",
  kilometers: "kilometres",
};

const PATTERN = new RegExp(`\\b(${Object.keys(US_TO_AU).join("|")})\\b`, "gi");

function matchCase(source: string, target: string): string {
  if (source === source.toUpperCase()) return target.toUpperCase();
  if (source[0] === source[0].toUpperCase()) {
    return target.charAt(0).toUpperCase() + target.slice(1);
  }
  return target;
}

export function toAustralianSpelling(text: string): string {
  return text.replace(PATTERN, (word) => matchCase(word, US_TO_AU[word.toLowerCase()]));
}
