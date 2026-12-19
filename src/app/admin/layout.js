export const metadata = {
  title: { default: "Portfolio CMS", template: "%s | Portfolio CMS" },
  description: "Portfolio content management workspace.",
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }) {
  return children;
}
