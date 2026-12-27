import { fill } from "./content";
document.querySelector("button")!.onclick = async () => {
  const status = document.getElementById("status")!;
  try {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    const data = JSON.parse(document.querySelector("textarea")!.value);
    const url = new URL(tab.url!);
    if (!tab.id || url.protocol !== "https:" || data.host !== url.hostname)
      throw Error();
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: fill,
      args: [data],
    });
    status.innerText =
      result +
      " fields filled. Check the highlighted answers. Complete declarations and submit yourself.";
  } catch {
    status.innerText =
      "Check the copied details and confirm the site matches the original listing.";
  }
};
