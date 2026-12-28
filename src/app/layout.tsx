import "@fontsource-variable/dm-sans";
import "@fontsource/fraunces/latin-400.css";
import "./style.css";
export const metadata = {
  title: "Fieldwork • Careers",
  description: "Your personal planning career workspace",
  robots: { index: false, follow: false },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-AU">
      <body>{children}</body>
    </html>
  );
}
