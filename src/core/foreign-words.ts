/**
 * Words of other languages that are also first names on the lists: "El director", "Der Händler",
 * "Merci". Some are no name in any text; others are ("Ella", "Mei"), and count as plain words only
 * where the text is not English.
 */

/** Words that are never a name by themselves. */
export const NEVER_A_NAME_ABROAD: ReadonlySet<string> = new Set(
  "El Él De Del Der Den Des Di Dal Les Von Van Wat Merci Regen Durante Esta Si Una".split(" "),
);

/** Words of Spanish, French, German, Italian, Portuguese and Dutch that are names in English. */
const WORDS_ABROAD: ReadonlySet<string> = new Set(
  `Ella Al Arte Rey Elle Celle Essa Nessa Dela Lei Mei Juli Morgen Eben Bald Tod Job Mag Rad Gib Kaiser Prinz Alleen Doe Dag Even Wilt Kort Bron Rand Haven Dode Moe Reine Prince Vin Vite Aime Ami Amie Jolie Dame Aura Cher Mort Mal Sal Vida Luz Alta Mayor Casi Gran Toma Chico Rica Valle Costa Dulce Viva Ora Nonna Cara Caro Terra Terza Natale Vivi Danni Lotta Quinta Flor Dona Mata Leia Janela Natal Mora Casar Manda Querida Fin`.split(
    /\s+/,
  ),
);

/** The small words of those languages that English does not have. */
const SMALL_WORDS_ABROAD =
  /(?<![\p{L}'’])(?:el|los|las|una|que|qué|por|para|con|pero|muy|más|mi|su|está|es|y|le|les|des|une|et|est|je|tu|nous|vous|mon|ma|sur|pour|avec|dans|pas|der|die|das|den|ein|eine|und|ist|ich|nicht|mit|mich|mir|wir|sie|il|lo|gli|che|non|sono|della|per|mio|o|os|um|uma|não|com|meu|het|een|en|ik|niet|moet|van|voor|zijn|mijn)(?![\p{L}'’])/giu;

/** The small words of English. */
const SMALL_WORDS_OF_ENGLISH =
  /(?<![\p{L}'’])(?:the|a|an|and|is|are|was|to|of|in|for|my|i|it|with|that|this|you|she|he|her|his|not|on|at|me|said|has|have)(?![\p{L}'’])/giu;

/** Letters that English does not use. */
const LETTERS_ABROAD = /[áàâãäçéèêëíìîïñóòôõöúùûüß¿¡]/giu;

/** Whether a text is in another language, by its small words and letters. */
export function isNotEnglish(text: string): boolean {
  const abroad = [...text.matchAll(SMALL_WORDS_ABROAD), ...text.matchAll(LETTERS_ABROAD)].length;
  return abroad > [...text.matchAll(SMALL_WORDS_OF_ENGLISH)].length;
}

/** Whether a first name is a plain word in a text that is not English. */
export function isAWordAbroad(name: string): boolean {
  return WORDS_ABROAD.has(name);
}
