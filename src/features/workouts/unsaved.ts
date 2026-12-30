/** Lets sign-out warn before dropping weekly drafts that only exist in memory. */
let unsaved = false;
export const setUnsaved = (value: boolean) => {
  unsaved = value;
};
export const hasUnsaved = () => unsaved;
