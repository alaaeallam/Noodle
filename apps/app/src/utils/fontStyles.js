import { font } from './typography'

// Role-based font names. Every value is a getter so it resolves to Montserrat
// or Cairo according to the active language when read.
//
// The legacy keys (Anton / Archivo* / MuseoSans*) are kept as aliases onto the
// brand roles so existing styles migrate without edits; prefer the role names
// (hero/title/button/body/label) in new code.
export const fontStyles = {
  get hero () { return font('hero') },
  get title () { return font('title') },
  get button () { return font('button') },
  get body () { return font('body') },
  get label () { return font('label') },

  // legacy aliases
  get Anton () { return font('hero') },
  get Archivo400 () { return font('body') },
  get Archivo500 () { return font('label') },
  get Archivo600 () { return font('button') },
  get Archivo700 () { return font('title') },
  get Archivo800 () { return font('hero') },
  get Archivo900 () { return font('hero') },
  get MuseoSans300 () { return font('body') },
  get MuseoSans500 () { return font('label') },
  get MuseoSans700 () { return font('title') }
}
