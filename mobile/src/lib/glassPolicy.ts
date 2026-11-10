// Unknown accessibility preferences deliberately use an opaque control surface.
export function shouldUseNativeGlass(
  platform: string,
  apiAvailable: boolean,
  designAvailable: boolean,
  reduceTransparency: boolean | null,
) {
  return (
    platform === "ios" &&
    apiAvailable &&
    designAvailable &&
    reduceTransparency === false
  );
}
