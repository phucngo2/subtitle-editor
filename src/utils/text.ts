/** Lower-cases and trims text for case-insensitive matching. */
export const normalize = (text: string) => text.toLocaleLowerCase().trim();
