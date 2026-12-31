/** Accept list for media files, shared by the toolbar, File menu and Ctrl/Cmd + O. */
export const MEDIA_ACCEPT = "video/*,audio/*";

/** Opens the system file picker and resolves with the chosen file, or null when none was chosen. */
export const pickFile = (accept: string): Promise<File | null> =>
  new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.oncancel = () => resolve(null);
    input.click();
  });
