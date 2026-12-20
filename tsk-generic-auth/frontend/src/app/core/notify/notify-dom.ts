/** Wiring for the buttons inside dialog HTML (they are plain DOM, outside Angular). */

/** Makes the button with `id` copy `text`, showing "Copied!" for two seconds. */
export function bindCopyButton(id: string, text: string, label: string): void {
  const button = document.getElementById(id);
  if (!button) return;
  button.onclick = () => {
    navigator.clipboard.writeText(text);
    button.textContent = 'Copied!';
    setTimeout(() => { button.textContent = label; }, 2000);
  };
}

/** Makes the button with `id` download `text` as a plain-text file. */
export function bindDownloadButton(id: string, text: string, fileName: string): void {
  const button = document.getElementById(id);
  if (!button) return;
  button.onclick = () => {
    const blob = new Blob([text], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
  };
}
