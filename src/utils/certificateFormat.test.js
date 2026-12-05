import {
  generateCertificateId,
  validateCertificateSlug,
  normalizeCertificateInput,
  certificateCheckChar,
  CERTIFICATE_ALPHABET,
  CERTIFICATE_SLUG_PATTERN,
} from "./certificateFormat";

const randomBytes = () => Uint8Array.from({ length: 8 }, () => Math.floor(Math.random() * 256));

describe("certificate IDs", () => {
  test("generated IDs have the expected shape and validate", () => {
    for (let i = 0; i < 500; i++) {
      const id = generateCertificateId(randomBytes());
      expect(id).toMatch(CERTIFICATE_SLUG_PATTERN);
      expect(validateCertificateSlug(id)).toBe(true);
    }
  });

  test("any single mistyped character is rejected", () => {
    const id = generateCertificateId(Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8]));
    const positions = [...id].map((c, i) => i).filter((i) => i >= 13 && id[i] !== "-");
    for (const p of positions) {
      for (const c of CERTIFICATE_ALPHABET) {
        if (c === id[p]) continue;
        const typo = id.slice(0, p) + c + id.slice(p + 1);
        expect(validateCertificateSlug(typo)).toBe(false);
      }
    }
  });

  test("normalizes lowercase, spaces, missing dashes, links and look-alike letters", () => {
    const id = generateCertificateId(Uint8Array.from([0, 1, 2, 3, 4, 5, 6, 7])); // contains 0 and 1
    const body = id.slice(13).replace(/-/g, "");
    expect(normalizeCertificateInput(id.toLowerCase())).toBe(id);
    expect(normalizeCertificateInput(`bls cert int ${body}`)).toBe(id);
    expect(normalizeCertificateInput(`https://www.brainlink.in/verify-certificate/${id}?ref=qr`)).toBe(id);
    expect(normalizeCertificateInput(id.replace(/0/g, "O").replace(/1/g, "I"))).toBe(id);
  });

  test("older formats still validate", () => {
    expect(validateCertificateSlug(normalizeCertificateInput("BLS/CERT/2026/AUG-001"))).toBe(true);
    expect(validateCertificateSlug("BLS-CERT-INT-SEP261001")).toBe(true);
  });

  test("rejects junk", () => {
    for (const bad of ["", "<script>", "BLS-CERT-INT-XXXX-XXXX-X", "BLS-CERT-INT-ABCD-EFGH", "'; DROP TABLE certificates;--"]) {
      expect(validateCertificateSlug(normalizeCertificateInput(bad))).toBe(false);
    }
  });

  test("check character is stable", () => {
    expect(certificateCheckChar("00000000")).toBe("0");
  });
});
