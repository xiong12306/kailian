import { createContext, useContext } from "react";

/** Ids of the enclosing Field's label and hint, for the control's aria-labelledby / aria-describedby. */
export interface FieldIds {
  labelId: string;
  hintId: string | undefined;
}

export const FieldContext = createContext<FieldIds | null>(null);

/** The enclosing Field's ids, or null outside a Field. */
export function useFieldIds(): FieldIds | null {
  return useContext(FieldContext);
}
