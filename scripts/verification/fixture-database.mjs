// Verification suites create records and may reset tables. The operator's
// migration command has a separate, explicit DATABASE_URL contract.
export function fixtureDatabase(value) {
  if (!value) {
    if (process.env.MEDORA_REQUIRE_DB === "1" && !process.env.MEDORA_TEST_DATABASE_URL)
      throw Error("MEDORA_TEST_DATABASE_URL is required when MEDORA_REQUIRE_DB=1");
    return undefined;
  }
  const error = "Verification requires a dedicated loopback PostgreSQL fixture database";
  const url = URL.parse(value);
  if (
    !url || !["postgres:", "postgresql:"].includes(url.protocol) ||
    !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
    !/^\/medora_(?:fixture|test|transition|unmapped|erase_imported|handoff)(?:_[a-z0-9]+)*$/.test(url.pathname) ||
    url.search || url.hash
  ) throw Error(error);
  return value;
}
