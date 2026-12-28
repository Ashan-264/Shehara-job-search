// Server only. Resolve the API host from a fixed list before sending credentials.
export function nylasConfig() {
  const {
    NYLAS_API_KEY: key,
    NYLAS_CLIENT_ID: clientId,
    NYLAS_REGION = "us",
  } = process.env;
  const region = NYLAS_REGION.toLowerCase();
  if (!clientId || !key || (region !== "us" && region !== "eu")) return null;
  return {
    key,
    clientId,
    region,
    base: "https://api." + region + ".nylas.com/v3",
  };
}
