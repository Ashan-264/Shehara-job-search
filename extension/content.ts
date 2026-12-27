export function fill(data: Record<string, string>) {
  if (location.hostname !== data.host || location.protocol !== "https:")
    return 0;
  const names = data.name.split(" ");
  const mapping: Record<string, string> = {
    name: data.name,
    fullname: data.name,
    firstname: names[0],
    givenname: names[0],
    lastname: names.at(-1)!,
    surname: names.at(-1)!,
    email: data.email,
    emailaddress: data.email,
    phone: data.phone,
    phonenumber: data.phone,
    mobile: data.phone,
    linkedin: data.linkedin,
    linkedinurl: data.linkedin,
    coverletter: data.letter,
  };
  let count = 0;
  for (const el of document.querySelectorAll<
    HTMLInputElement | HTMLTextAreaElement
  >(
    'input[type="text"],input:not([type]),input[type="tel"],input[type="email"],input[type="url"],textarea',
  )) {
    if (
      el.value ||
      el.disabled ||
      el.readOnly ||
      !el.getClientRects().length ||
      el.closest("form")?.querySelector("input[type=password]")
    )
      continue;
    const key = (
      el.labels?.[0]?.textContent ||
      el.getAttribute("aria-label") ||
      el.name
    )
      .toLowerCase()
      .replace(/[\s*_-]/g, "");
    if (!Object.hasOwn(mapping, key) || !mapping[key]) continue;
    const setter = Object.getOwnPropertyDescriptor(
      el instanceof HTMLInputElement
        ? HTMLInputElement.prototype
        : HTMLTextAreaElement.prototype,
      "value",
    )!.set!;
    setter.call(el, mapping[key]);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    el.style.outline = "2px solid #e39b45";
    count++;
  }
  return count;
}
