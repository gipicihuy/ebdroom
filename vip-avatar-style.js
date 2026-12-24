// VIP styles may decorate the avatar edge with a shadow. The frame owns its geometry.
globalThis.ebVipAvatarStyle = function vipAvatarStyle(css) {
  if (typeof css !== "string") return "";
  const shadows = css.matchAll(/(?:^|;)\s*box-shadow\s*:\s*([^;{}]+)/gi);
  let value = "";
  for (const [, shadow] of shadows) value = shadow.replace(/\s*!important\s*$/i, "").trim();
  return value ? `box-shadow:${value};` : "";
};
