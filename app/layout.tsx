import type { Metadata } from 'next';
import { PwaRegister } from './PwaRegister';

export const metadata: Metadata = {
  title: 'SokoLite',
  description: 'Fast mobile-first storefront infrastructure',
  manifest: '/manifest.json',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: 'system-ui, sans-serif' }}>
        <PwaRegister />
        {children}
      </body>
    </html>
  );
}
