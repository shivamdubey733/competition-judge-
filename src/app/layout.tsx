import type { Metadata } from 'next';
import './globals.css';
import { AuthProvider } from '@/context/AuthContext';
import { Navbar } from '@/components/Navbar';
import { RefreshLoader } from '@/components/RefreshLoader';

export const metadata: Metadata = {
  title: 'COMPETITION JUDGE – Smart Evaluation System',
  description:
    'Professional, secure competition judging and scoring management system with automatic multi-judge score aggregation, live rankings, and podium results.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased selection:bg-blue-600 selection:text-white">
        <AuthProvider>
          <RefreshLoader />
          <div className="min-h-screen flex flex-col">
            <Navbar />
            <main className="flex-1 flex flex-col">{children}</main>
          </div>
        </AuthProvider>
      </body>
    </html>
  );
}
