import { font } from "./typography";

// Role-based brand font names (getters → Montserrat or Cairo for the active
// language). Legacy Anton/Archivo keys alias onto brand roles.
export const fontStyles = {
  get hero() { return font("hero"); },
  get title() { return font("title"); },
  get button() { return font("button"); },
  get body() { return font("body"); },
  get label() { return font("label"); },
  get Anton() { return font("title"); },
  get Archivo400() { return font("body"); },
  get Archivo500() { return font("label"); },
  get Archivo600() { return font("button"); },
  get Archivo700() { return font("title"); },
  get Archivo800() { return font("button"); },
  get Archivo900() { return font("hero"); },
};
