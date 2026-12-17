import './globals.css';

export const metadata = { title: 'PPC Tracker' };

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
