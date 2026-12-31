let frame: HTMLIFrameElement | null = null;

/**
 * Print a complete HTML page.
 *
 * Uses a hidden frame, not window.open(): the desktop app's window sends pop-ups
 * to the browser, where they arrive empty, and browsers may block them.
 */
export function printHtml(html: string): void {
  // The previous one is kept until now because printing may still be using it.
  frame?.remove();
  const current = document.createElement("iframe");
  current.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  current.onload = () => {
    current.contentWindow?.focus();
    current.contentWindow?.print();
  };
  current.srcdoc = html;
  document.body.appendChild(current);
  frame = current;
}
