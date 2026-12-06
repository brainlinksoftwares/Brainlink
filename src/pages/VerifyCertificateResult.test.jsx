import { render, screen } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import VerifyCertificateResult from "./VerifyCertificateResult";
import { generateCertificateId } from "../utils/certificateFormat";

const ID = generateCertificateId(Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8])); // a valid ID (correct check character)

jest.mock("../common/Layout", () => ({ children }) => <div>{children}</div>);

const cert = (fileUrl) => ({
  certificate_number: ID, certificate_slug: ID, recipient_name: "Riya Sharma",
  certificate_title: "Certificate of Internship", internship_role: "Web Developer Intern", department: null, project_name: null,
  organisation_name: "Brainlink Softwares", internship_start_date: "2026-06-01", internship_end_date: "2026-08-31",
  issue_date: "2026-09-05", status: "valid", certificate_file_url: fileUrl,
});

function renderWith(fileUrl) {
  global.fetch = jest.fn(() => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ status: "found", certificate: cert(fileUrl) }) }));
  render(
    <HelmetProvider>
      <MemoryRouter initialEntries={[`/verify-certificate/${ID}`]}>
        <Routes><Route path="/verify-certificate/:certificateSlug" element={<VerifyCertificateResult />} /></Routes>
      </MemoryRouter>
    </HelmetProvider>
  );
}

test("scanning the QR shows the details and the certificate PDF from Google Drive", async () => {
  renderWith("https://drive.google.com/file/d/abc123DEF456/view");
  expect(await screen.findByText("Certificate Verified")).toBeInTheDocument();
  expect(screen.getAllByText("Riya Sharma").length).toBeGreaterThan(0);
  const frame = await screen.findByTitle(`Certificate ${ID} issued to Riya Sharma`);
  expect(frame).toHaveAttribute("src", "https://drive.google.com/file/d/abc123DEF456/preview");
  expect(screen.getByRole("link", { name: /view original certificate/i })).toHaveAttribute("href", "https://drive.google.com/file/d/abc123DEF456/view");
});

test("ignores file links that are not Google Drive files", async () => {
  renderWith("https://evil.example.com/fake.pdf");
  expect(await screen.findByText("Certificate Verified")).toBeInTheDocument();
  expect(screen.queryByTitle(/issued to/)).toBeNull();
  expect(screen.queryByRole("link", { name: /view original certificate/i })).toBeNull();
});

test("lists the offer letter and LOR issued under the same credential", async () => {
  global.fetch = jest.fn(() => Promise.resolve({
    ok: true, status: 200,
    json: () => Promise.resolve({ status: "found", certificate: { ...cert("https://drive.google.com/file/d/abc123DEF456/view"), documents: {
      offer: { date: "2026-05-27", fileUrl: "https://drive.google.com/file/d/offer123456789/view" },
      lor: { date: "2026-09-05", fileUrl: null },
    } } }),
  }));
  render(
    <HelmetProvider>
      <MemoryRouter initialEntries={[`/verify-certificate/${ID}`]}>
        <Routes><Route path="/verify-certificate/:certificateSlug" element={<VerifyCertificateResult />} /></Routes>
      </MemoryRouter>
    </HelmetProvider>
  );
  expect(await screen.findByText("Documents issued under this credential")).toBeInTheDocument();
  expect(screen.getByText("Offer Letter")).toBeInTheDocument();
  expect(screen.getByText("Letter of Recommendation")).toBeInTheDocument();
  const pdfLinks = screen.getAllByRole("link", { name: "View PDF" }).map((a) => a.getAttribute("href"));
  expect(pdfLinks).toContain("https://drive.google.com/file/d/offer123456789/view");
  expect(screen.getByText("On record")).toBeInTheDocument(); // LOR issued, link not added yet
});
