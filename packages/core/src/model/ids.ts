import { customAlphabet } from "nanoid";

const alphabet = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
const gen = customAlphabet(alphabet, 10);

/** Url-safe random id that satisfies `ID_RE`. */
export function newId(prefix = ""): string {
  return prefix + gen();
}
