/** Accept list for media files, shared by the toolbar, File menu and Ctrl/Cmd + O. */
export const MEDIA_ACCEPT = "video/*,audio/*";

/** Opens the system file picker and resolves with the chosen files, or none when cancelled. */
export const pickFiles = (accept: string, multiple = true): Promise<File[]> =>
  new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.multiple = multiple;
    input.onchange = () => resolve(Array.from(input.files ?? []));
    input.oncancel = () => resolve([]);
    input.click();
  });

/** Opens the system file picker and resolves with the chosen file, or null when none was chosen. */
export const pickFile = async (accept: string): Promise<File | null> =>
  (await pickFiles(accept, false))[0] ?? null;
