import '@/index.css';
import Providers from './providers';

const FAVICON = "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='8' fill='%232C2727'/><circle cx='16' cy='13' r='9' fill='%23ffb625' opacity='.35'/><path d='M16 6a7 7 0 0 0-4 12.7V21h8v-2.3A7 7 0 0 0 16 6z' fill='%23ffc94f'/><rect x='12.5' y='22.5' width='7' height='2' rx='1' fill='%23d8d0ce'/><rect x='13.5' y='25.5' width='5' height='2' rx='1' fill='%23b7aba8'/></svg>";

export const metadata = {
  title: 'IdeaLoop AI',
  description: 'IdeaLoop AI — AI-powered innovation lifecycle. Every Idea Matters. Every Innovation Counts.',
  icons: { icon: FAVICON },
};

export const viewport = { width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
