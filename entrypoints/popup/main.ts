import type { BackgroundRequest, BackgroundResponse } from "../../lib/messages";

function send<T extends BackgroundResponse>(
  message: BackgroundRequest,
): Promise<T> {
  return chrome.runtime.sendMessage(message) as Promise<T>;
}

const urlInput = document.getElementById("figma-url") as HTMLTextAreaElement;
const openBtn = document.getElementById("open-btn") as HTMLButtonElement;
const refreshBtn = document.getElementById("refresh-btn") as HTMLButtonElement;
const closeBtn = document.getElementById("close-btn") as HTMLButtonElement;
const pasteBtn = document.getElementById("paste-btn") as HTMLButtonElement;
const errorEl = document.getElementById("error") as HTMLParagraphElement;
const tokenWarning = document.getElementById("token-warning") as HTMLParagraphElement;
const sessionInfo = document.getElementById("session-info") as HTMLParagraphElement;

function showError(message: string): void {
  errorEl.textContent = message;
  errorEl.hidden = false;
}

function clearError(): void {
  errorEl.hidden = true;
  errorEl.textContent = "";
}

function openOptions(e: Event): void {
  e.preventDefault();
  void chrome.runtime.openOptionsPage();
}

document.getElementById("open-options")?.addEventListener("click", openOptions);
document.getElementById("open-options-warn")?.addEventListener("click", openOptions);

async function loadState(): Promise<void> {
  const res = await send<BackgroundResponse & { session?: { label: string; url: string } | null; hasToken?: boolean }>({
    type: "portal:get-session",
  });

  if (!res.ok) return;

  const hasToken = "hasToken" in res && res.hasToken;
  tokenWarning.hidden = Boolean(hasToken);
  openBtn.disabled = !hasToken;

  const session = "session" in res ? res.session : null;
  refreshBtn.disabled = !session;
  closeBtn.disabled = !session;

  if (session) {
    sessionInfo.hidden = false;
    sessionInfo.textContent = `Active: ${session.label}`;
    if (!urlInput.value.trim()) {
      urlInput.value = session.url;
    }
  } else {
    sessionInfo.hidden = true;
  }
}

pasteBtn.addEventListener("click", async () => {
  clearError();
  try {
    const text = await navigator.clipboard.readText();
    if (text.trim()) {
      urlInput.value = text.trim();
    }
  } catch {
    showError("Could not read clipboard. Paste manually with Cmd/Ctrl+V.");
  }
});

openBtn.addEventListener("click", async () => {
  clearError();
  const url = urlInput.value.trim();
  if (!url) {
    showError("Paste a Figma design link with node-id.");
    return;
  }

  openBtn.disabled = true;
  try {
    const res = await send<BackgroundResponse>({ type: "portal:open", url });
    if (!res.ok) {
      showError(res.error);
      return;
    }
    await loadState();
  } catch (error) {
    showError(error instanceof Error ? error.message : "Failed to open portal.");
  } finally {
    openBtn.disabled = false;
    await loadState();
  }
});

refreshBtn.addEventListener("click", async () => {
  clearError();
  refreshBtn.disabled = true;
  try {
    const res = await send<BackgroundResponse>({ type: "portal:refresh" });
    if (!res.ok) showError(res.error);
  } catch (error) {
    showError(error instanceof Error ? error.message : "Refresh failed.");
  } finally {
    await loadState();
  }
});

closeBtn.addEventListener("click", async () => {
  clearError();
  const res = await send<BackgroundResponse>({ type: "portal:close" });
  if (!res.ok) showError(res.error);
  await loadState();
});

void loadState();

void navigator.clipboard.readText().then((text) => {
  if (text.includes("figma.com") && !urlInput.value.trim()) {
    urlInput.value = text.trim();
  }
}).catch(() => {
  // Clipboard access may require a user gesture; Paste button remains available.
});
