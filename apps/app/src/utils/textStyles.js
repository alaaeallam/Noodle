import { scale } from './scaling'
import { font } from './typography'
import { fontSize } from '../theme/tokens'

// Sizes follow the brand type scale (Display 32 / H1 28 / H2 24 / H3 20 /
// body 16 / small 14 / caption 12). The default `Normal` size is 14 (was 12)
// and `H4` carries the 16pt body size, so existing layouts grow modestly
// instead of jumping straight to 16.
//
// Font families are getters: they resolve to Montserrat or Cairo for the
// active language each time a style is built.
export const textStyles = {
  Display: {
    fontSize: scale(fontSize.display),
    get fontFamily () { return font('hero') }
  },
  H1: {
    fontSize: scale(fontSize.h1),
    get fontFamily () { return font('hero') }
  },
  H2: {
    fontSize: scale(fontSize.h2),
    get fontFamily () { return font('title') }
  },
  H3: {
    fontSize: scale(fontSize.h3),
    get fontFamily () { return font('title') }
  },
  H4: {
    fontSize: scale(fontSize.body)
  },
  H5: {
    fontSize: scale(fontSize.small)
  },
  Normal: {
    fontSize: scale(fontSize.small)
  },
  Small: {
    fontSize: scale(fontSize.caption)
  },
  Smaller: {
    fontSize: scale(10)
  },
  Regular: {
    get fontFamily () { return font('body') }
  },
  Medium: {
    get fontFamily () { return font('label') }
  },
  SemiBold: {
    get fontFamily () { return font('button') }
  },
  Bold: {
    get fontFamily () { return font('title') }
  },
  Bolder: {
    get fontFamily () { return font('hero') }
  },
  Center: {
    textAlign: 'center'
  },
  Right: {
    textAlign: 'right'
  },
  Left: {
    textAlign: 'left'
  },
  UpperCase: {
    textTransform: 'uppercase'
  },
  LineOver: {
    textDecorationLine: 'line-through'
  },
  B700: {
    fontWeight: '700'
  },
  TextItalic: {
    fontStyle: 'italic'
  }
}
