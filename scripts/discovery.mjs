export function missingSuites(expected, output) {
  const normalized = output.replaceAll("\\", "/");
  return expected.filter((file) => !normalized.includes(file.replaceAll("\\", "/")));
}
