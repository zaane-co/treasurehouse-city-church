type VoiceInfo = Pick<SpeechSynthesisVoice, "lang" | "name" | "localService">;

/** Names used by the natural-sounding voices, and by the old robotic ones browsers still list first. */
const NATURAL = /natural|neural|enhanced|premium|^google /i;
const ROBOTIC =
  /^microsoft (?!.*natural)|espeak|^(albert|bad news|bahh|bells|boing|bubbles|cellos|eddy|flo|fred|good news|grandma|grandpa|jester|junior|kathy|organ|ralph|reed|rocko|sandy|shelley|superstar|trinoids|whisper|wobble|zarvox)\b/i;
const ACCENTS = ["en-GB", "en-NG"];

/**
 * The best English voice a device offers for reading aloud: a natural-sounding one first, and among
 * those Nigerian, then British. Abeo, the voice the church chose, wins where a browser offers it.
 * Voices that need the internet are left out when there is none.
 */
export function pickVoice<T extends VoiceInfo>(voices: T[], online: boolean): T | undefined {
  const score = (v: T) =>
    (NATURAL.test(v.name) ? 20 : ROBOTIC.test(v.name) ? 0 : 10) +
    ACCENTS.indexOf(v.lang.replace("_", "-")) +
    (/\babeo\b/i.test(v.name) ? 1 : 0);
  return voices
    .filter((v) => /^en\b/i.test(v.lang.replace("_", "-")) && (online || v.localService))
    .reduce<T | undefined>((best, v) => (!best || score(v) > score(best) ? v : best), undefined);
}
