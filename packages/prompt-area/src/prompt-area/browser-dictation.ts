/** What a dictation engine calls while it listens. */
export type DictationEvents = {
  /**
   * Everything heard since the start: `final` won't change any more, `interim`
   * still can.
   */
  onText: (final: string, interim: string) => void
  /** Called once, after the last text. `error` is a code such as `'not-allowed'`. */
  onEnd: (error?: string) => void
}

/** Starts listening. `stop` still delivers the last words, `cancel` drops them. */
export type DictationEngine = (
  events: DictationEvents,
  lang?: string,
) => { stop: () => void; cancel: () => void }

// TypeScript's DOM types leave the recognition half of the Web Speech API out.
type Recognition = {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult:
    ((e: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}

export function getSpeechRecognition(): (new () => Recognition) | undefined {
  const scope = globalThis as {
    SpeechRecognition?: new () => Recognition
    webkitSpeechRecognition?: new () => Recognition
  }
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition
}

/** The browser's own speech recognition, which may send the audio to the browser's vendor. */
export const browserDictation: DictationEngine = ({ onText, onEnd }, lang) => {
  const Recognition = getSpeechRecognition()
  if (!Recognition) throw new Error('This browser has no speech recognition')
  const recognition = new Recognition()
  if (lang) recognition.lang = lang
  recognition.interimResults = true
  // Chrome on Android repeats earlier words in this mode.
  recognition.continuous = !/Android/.test(navigator.userAgent)
  let error: string | undefined
  recognition.onresult = ({ results }) => {
    const text = (isFinal: boolean) =>
      Array.from(results)
        .filter((result) => result.isFinal === isFinal)
        .map((result) => result[0].transcript)
        .join('')
    onText(text(true), text(false))
  }
  recognition.onerror = (e) => {
    error = e.error
  }
  recognition.onend = () => onEnd(error)
  recognition.start()
  return { stop: () => recognition.stop(), cancel: () => recognition.abort() }
}
