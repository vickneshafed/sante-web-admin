// The dialog shows the expected text as HTML, which hides double and trailing spaces, and a name can hold accents
// or invisible characters the user cannot see. Clean both sides before comparing.
const clean = (text: string) => text.normalize('NFC').replace(/\p{Cf}/gu, '').replace(/\s+/g, ' ').trim()

export const sameConfirmation = (typed: string, expected: string) => clean(typed) === clean(expected)
